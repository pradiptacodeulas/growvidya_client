import { useEffect, useState, useCallback, useMemo } from 'react';
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from '../../utils/toast';
import {
  fetchStudentStudyMaterialsApi,
  fetchStudentMaterialTypesApi,
} from '../../api/studentPortal.api';
import { resolveImageUrl } from '../../utils/url.util';
import AppSelect from '../../components/common/AppSelect';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';
import RichTextViewer from '../../components/common/RichTextViewer';
import { getRichTextPlainText, isRichTextEmpty } from '../../utils/richText.util';

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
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
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return str;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatFileSize = (rawSize) => {
  const num = Number(rawSize);
  if (!rawSize || Number.isNaN(num) || num <= 0) return null;
  if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${num} KB`;
};

const StudentStudyMaterial = () => {
  const [materials, setMaterials] = useState([]);
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [materialTypes, setMaterialTypes] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [selectedType, setSelectedType] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedMaterial, setSelectedMaterial] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(async () => {
      try {
        const typeRes = await fetchStudentMaterialTypesApi();
        if (cancelled) return;
        const types = Array.isArray(typeRes?.data?.data)
          ? typeRes.data.data
          : Array.isArray(typeRes?.data)
          ? typeRes.data
          : [];
        setMaterialTypes(types);
      } catch {
        // Optional dropdown lookup
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMaterials = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentStudyMaterialsApi({
          page,
          limit,
          search: debouncedSearch,
          subject_id: selectedSubject,
          material_type_id: selectedType,
        });
        const payload = res?.data?.data ?? res?.data ?? {};
        if (Array.isArray(payload)) {
          setMaterials(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setMaterials(items);
          if (Array.isArray(payload.subjects)) {
            setSubjectOptions(payload.subjects);
          }
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load study materials.');
        }
        setMaterials([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit, debouncedSearch, selectedSubject, selectedType]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadMaterials({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadMaterials]);

  const subjectSelectOptions = useMemo(
    () =>
      subjectOptions.map((sub) => ({
        value: String(sub.id),
        label: sub.name,
      })),
    [subjectOptions]
  );

  const typeSelectOptions = useMemo(
    () =>
      materialTypes.map((t) => ({
        value: String(t.id),
        label: t.material_type_name || t.name || `Type #${t.id}`,
      })),
    [materialTypes]
  );

  const hasFilters = Boolean(selectedType || selectedSubject || searchInput.trim());

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="mb-1 fw-bold">Study Material &amp; Learning Resources</h3>
          <p className="text-muted mb-0">
            Access class handouts, chapter notes, reference guides, and study documents uploaded by your teachers.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="px-3 py-2">
            {pagination.total} Material{pagination.total === 1 ? '' : 's'}
          </Badge>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadMaterials()}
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

      {/* Single Unified Materials Card with Server Pagination */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom py-3">
          <Row className="g-2 align-items-center">
            <Col lg={4}>
              <Form.Control
                type="search"
                placeholder="Search title, chapter, subject..."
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
                aria-label="Filter by material type"
                placeholder="All Material Types"
                options={typeSelectOptions}
                value={typeSelectOptions.find((o) => o.value === String(selectedType)) || null}
                onChange={(opt) => {
                  setSelectedType(opt ? opt.value : '');
                  setPage(1);
                }}
              />
            </Col>
            <Col lg={2} className="d-flex justify-content-lg-end">
              {hasFilters && (
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedType('');
                    setSelectedSubject('');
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
                  <th>Title &amp; Chapter</th>
                  <th>Subject</th>
                  <th>Type</th>
                  <th>Published &amp; File</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-5 text-muted">
                      <Spinner animation="border" size="sm" className="me-2 text-primary" />
                      Loading study materials...
                    </td>
                  </tr>
                ) : materials.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4">
                      <NoData
                        title="No Study Materials Found"
                        message={
                          hasFilters
                            ? 'No study materials match your current filters.'
                            : 'No study materials have been uploaded for your class yet.'
                        }
                        imageHeight={100}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  materials.map((item, idx) => {
                    const rawAttachment =
                      item.file_path || item.attachment || item.file_url || item.document;
                    const fileUrl = rawAttachment ? resolveImageUrl(rawAttachment) : null;
                    const canDownload = Number(item.allow_download ?? 1) === 1;
                    const sizeText = formatFileSize(item.file_size || item.attachment_size);
                    const extText = (item.file_type || item.attachment_extension || '')
                      .replace(/^\./, '')
                      .toUpperCase();
                    const cellClass = idx === materials.length - 1 ? 'border-bottom-0' : '';

                    return (
                      <tr key={item.id || idx}>
                        <td className={cellClass}>
                          <span className="fw-semibold text-dark d-block">
                            {item.title || '-'}
                          </span>
                          {item.chapter && (
                            <span className="text-primary small d-block">
                              Chapter: {item.chapter}
                            </span>
                          )}
                          {!isRichTextEmpty(item.description) && (
                            <span
                              className="text-muted small d-block text-truncate"
                              style={{ maxWidth: '320px' }}
                              title={getRichTextPlainText(item.description)}
                            >
                              {getRichTextPlainText(item.description)}
                            </span>
                          )}
                        </td>
                        <td className={cellClass}>
                          <Badge bg="primary" className="px-2 py-1">
                            {item.subject_name || '—'}
                          </Badge>
                        </td>
                        <td className={cellClass}>
                          <Badge bg="light" text="dark" className="px-2 py-1">
                            {item.material_type_name || 'Study Material'}
                          </Badge>
                        </td>
                        <td className={cellClass}>
                          <span className="d-block text-dark">
                            {formatDate(item.publish_date || item.created_at)}
                          </span>
                          {(extText || sizeText) && (
                            <span className="text-muted small">
                              {[extText, sizeText].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className={`text-end text-nowrap ${cellClass}`}>
                          <div className="d-inline-flex align-items-center gap-1">
                            {!isRichTextEmpty(item.description) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-secondary"
                                onClick={() => setSelectedMaterial(item)}
                              >
                                Details
                              </Button>
                            )}
                            {fileUrl ? (
                              <>
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-sm btn-outline-primary"
                                >
                                  View
                                </a>
                                {canDownload && (
                                  <a
                                    href={fileUrl}
                                    download={item.attachment_original_name || true}
                                    className="btn btn-sm btn-primary"
                                  >
                                    Download
                                  </a>
                                )}
                              </>
                            ) : (
                              isRichTextEmpty(item.description) && (
                                <span className="text-muted small">No attachment</span>
                              )
                            )}
                          </div>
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

      {/* Study Material Details Modal */}
      <Modal
        show={Boolean(selectedMaterial)}
        onHide={() => setSelectedMaterial(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <div>
            <Modal.Title as="h5" className="fw-bold mb-1">
              {selectedMaterial?.title || 'Study Material Details'}
            </Modal.Title>
            <div className="d-flex align-items-center gap-2 small text-muted flex-wrap">
              {selectedMaterial?.subject_name && (
                <span>
                  Subject: <strong>{selectedMaterial.subject_name}</strong>
                </span>
              )}
              {selectedMaterial?.chapter && (
                <>
                  <span>&bull;</span>
                  <span>
                    Chapter: <strong>{selectedMaterial.chapter}</strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </Modal.Header>
        <Modal.Body className="p-4">
          <span className="text-muted fw-semibold small d-block mb-2">Description</span>
          <RichTextViewer
            html={selectedMaterial?.description}
            emptyText="No description provided."
            className="p-3 bg-light rounded-3 border text-dark"
            style={{ maxHeight: '420px', overflowY: 'auto' }}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="px-4"
            onClick={() => setSelectedMaterial(null)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudentStudyMaterial;
