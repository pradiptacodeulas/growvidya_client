import { useEffect, useState, useCallback, useMemo } from 'react';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  fetchStudentStudyMaterialsApi,
  fetchStudentMaterialTypesApi,
} from '../../api/studentPortal.api';
import { resolveImageUrl } from '../../utils/url.util';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';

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

  const typeOptions = useMemo(
    () =>
      materialTypes.map((t) => ({
        id: String(t.id),
        name: t.material_type_name || t.name || `Type #${t.id}`,
      })),
    [materialTypes]
  );

  const hasFilters = Boolean(selectedType || selectedSubject || searchInput.trim());

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Study Material &amp; Learning Resources</h3>
          <p className="text-muted fs-14 mb-0">
            Access class handouts, chapter notes, reference guides, and study documents uploaded by your teachers.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="fs-13 px-3 py-2">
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
                size="sm"
                type="search"
                placeholder="Search title, chapter, subject..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </Col>
            <Col sm={6} lg={3}>
              <Form.Select
                size="sm"
                aria-label="Filter by subject"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Subjects</option>
                {subjectOptions.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </Form.Select>
            </Col>
            <Col sm={6} lg={3}>
              <Form.Select
                size="sm"
                aria-label="Filter by material type"
                value={selectedType}
                onChange={(e) => {
                  setSelectedType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Material Types</option>
                {typeOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Form.Select>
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
                <tr className="fs-13 text-muted text-uppercase">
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
                    <td colSpan={5} className="text-center py-5 text-muted fs-14">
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
                          <span className="fw-semibold text-dark fs-14 d-block">
                            {item.title || '-'}
                          </span>
                          {item.chapter && (
                            <span className="text-primary fs-12 d-block">
                              Chapter: {item.chapter}
                            </span>
                          )}
                          {item.description && (
                            <span className="text-muted fs-12 d-block">{item.description}</span>
                          )}
                        </td>
                        <td className={cellClass}>
                          <Badge bg="primary" className="fs-12 px-2 py-1">
                            {item.subject_name || 'General'}
                          </Badge>
                        </td>
                        <td className={cellClass}>
                          <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                            {item.material_type_name || 'Study Material'}
                          </Badge>
                        </td>
                        <td className={`fs-14 ${cellClass}`}>
                          <span className="d-block text-dark">
                            {formatDate(item.publish_date || item.created_at)}
                          </span>
                          {(extText || sizeText) && (
                            <span className="text-muted fs-12">
                              {[extText, sizeText].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className={`text-end text-nowrap ${cellClass}`}>
                          {fileUrl ? (
                            <div className="d-inline-flex align-items-center gap-1">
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
                            </div>
                          ) : (
                            <span className="text-muted fs-13">No attachment</span>
                          )}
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

export default StudentStudyMaterial;
