import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import {
  fetchChildStudyMaterialsApi,
  fetchChildMaterialTypesApi,
} from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import InfiniteScrollFooter from '../../components/common/InfiniteScrollFooter';
import useServerInfiniteScroll from '../../hooks/useServerInfiniteScroll';
import NoData from '../../components/common/NoData';
import AppSelect from '../../components/common/AppSelect';
import RichTextViewer from '../../components/common/RichTextViewer';
import { getRichTextPlainText, isRichTextEmpty } from '../../utils/richText.util';

const ParentStudyMaterial = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [materialTypes, setMaterialTypes] = useState([]);
  const [selectedType, setSelectedType] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState(null);

  useEffect(() => {
    const loadTypes = async () => {
      try {
        const typesRes = await fetchChildMaterialTypesApi().catch(() => ({ data: [] }));
        const typesList = Array.isArray(typesRes?.data?.data)
          ? typesRes.data.data
          : Array.isArray(typesRes?.data)
            ? typesRes.data
            : [];
        setMaterialTypes(typesList);
      } catch (err) {
        console.error('Failed to load material types:', err);
      }
    };
    loadTypes();
  }, [activeChild?.school_id]);

  const {
    items: materials,
    meta: materialsMeta,
    total: totalMaterials,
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
    debounceMs: 300,
    deps: [activeChild?.id, selectedType, selectedSubject, searchQuery],
    fetchPage: async ({ page, limit }) => {
      const res = await fetchChildStudyMaterialsApi(activeChild.id, {
        page,
        limit,
        search: searchQuery.trim(),
        material_type_id: selectedType,
        subject_id: selectedSubject,
      });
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
        meta: { subjects: Array.isArray(payload?.subjects) ? payload.subjects : null },
      };
    },
    onError: (err) => {
      console.error('Failed to load study materials:', err);
    },
  });

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    '';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || activeChild?.admission_no || '-';
  const className = activeChild?.class_name || activeChild?.class || '-';
  const sectionName = activeChild?.section_name || activeChild?.section || '';
  const rollNumber = activeChild?.roll_number || activeChild?.roll_no || '-';

  // Prefer complete server-provided distinct subjects list so dropdown stays complete across pages
  const subjectList = useMemo(() => {
    if (Array.isArray(materialsMeta?.subjects) && materialsMeta.subjects.length > 0) {
      return materialsMeta.subjects;
    }
    const map = new Map();
    materials.forEach((m) => {
      if (m.subject_name) {
        map.set(m.subject_name, m.subject_id || m.subject_name);
      }
    });
    return Array.from(map.entries()).map(([name, id]) => ({ id, name }));
  }, [materialsMeta, materials]);

  // Material type options for dropdown
  const typeOptions = useMemo(() => {
    if (materialTypes.length > 0) {
      return materialTypes.map((t) => ({
        id: String(t.id),
        name: t.material_type_name,
      }));
    }
    const map = new Map();
    materials.forEach((m) => {
      if (m.material_type_id && m.material_type_name) {
        map.set(String(m.material_type_id), m.material_type_name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [materialTypes, materials]);

  const typeSelectOptions = useMemo(
    () => typeOptions.map((t) => ({ value: String(t.id), label: t.name })),
    [typeOptions]
  );

  const subjectSelectOptions = useMemo(
    () => subjectList.map((s) => ({ value: String(s.id || s.name), label: s.name })),
    [subjectList]
  );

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

  const getMaterialType = (item) => {
    if (item.material_type_name) return item.material_type_name;
    const title = (item.title || '').toLowerCase();
    if (title.includes('syllabus')) return 'Syllabus';
    if (title.includes('lecture') || title.includes('notes')) return 'Lecture Notes';
    if (title.includes('book') || title.includes('reference')) return 'Reference Book';
    if (title.includes('exam')) return 'Exam Note';
    return 'Study Guide';
  };

  const isPdf = (item) => {
    const path = (item.file_path || item.title || '').toLowerCase();
    return (
      path.endsWith('.pdf') ||
      item.file_type?.toLowerCase().includes('pdf') ||
      !path.includes('syllabus')
    );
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

      {/* Filters & Header Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <Card.Title as="h5" className="fw-bold text-dark mb-0">
            Class Study Materials
          </Card.Title>

          <div className="d-flex align-items-center flex-wrap gap-2">
            <div style={{ minWidth: '175px' }}>
              <AppSelect
                id="parent-material-type-filter"
                options={typeSelectOptions}
                value={typeSelectOptions.find((opt) => opt.value === String(selectedType)) || null}
                onChange={(opt) => setSelectedType(opt ? opt.value : '')}
                placeholder="All Types"
                isClearable
              />
            </div>

            <div style={{ minWidth: '185px' }}>
              <AppSelect
                id="parent-material-subject-filter"
                options={subjectSelectOptions}
                value={
                  subjectSelectOptions.find((opt) => opt.value === String(selectedSubject)) || null
                }
                onChange={(opt) => setSelectedSubject(opt ? opt.value : '')}
                placeholder="All Subjects"
                isClearable
              />
            </div>

            <div style={{ minWidth: '190px' }}>
              <InputGroup>
                <InputGroup.Text className="bg-white">
                  <i className="ti ti-search text-muted"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search title, chapter..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </InputGroup>
            </div>

            {(selectedType || selectedSubject || searchQuery) && (
              <Button
                type="button"
                variant="outline-secondary"
                size="sm"
                className="d-inline-flex align-items-center"
                onClick={() => {
                  setSelectedType('');
                  setSelectedSubject('');
                  setSearchQuery('');
                }}
                title="Clear all filters"
              >
                <i className="ti ti-x me-1"></i> Clear
              </Button>
            )}
          </div>
        </Card.Header>
      </Card>

      {/* Study Materials List Grid */}
      {loading ? (
        <Card className="shadow-sm p-5 text-center">
          <Card.Body className="text-muted">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span>Loading study materials...</span>
          </Card.Body>
        </Card>
      ) : materials.length === 0 ? (
        <Card id="noMatchMessage" className="shadow-sm mt-3">
          <Card.Body>
            <NoData
              title="No Matching Study Materials Found"
              message="Try searching for a different keyword or select another subject filter."
              imageHeight={120}
              py={4}
            />
          </Card.Body>
        </Card>
      ) : (
        <>
          <Row className="g-3" id="materialsGrid">
            {materials.map((item) => {
            const matType = getMaterialType(item);
            const rawAttachment = item.file_path || item.attachment;
            const fileUrl = rawAttachment ? resolveImageUrl(rawAttachment) : null;
            const pdf = isPdf(item);
            const subject = item.subject_name || '-';
            const dateStr = formatDate(item.created_at || item.date);
            const fileSize = item.file_size ? `${item.file_size} KB` : null;
            const chapter =
              item.chapter || (item.title?.includes('|') ? item.title.split('|')[1]?.trim() : null);

            return (
              <Col
                key={item.id}
                md={6}
                lg={4}
                className="material-item"
                data-title={`${item.title} ${getRichTextPlainText(item.description)}`}
              >
                <Card
                  className="h-100 shadow-sm"
                  style={{ borderLeft: '4px solid var(--bs-primary, #0a2540)' }}
                >
                  <Card.Body className="p-4 d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-1">
                        <Badge
                          pill
                          bg="primary-subtle"
                          text="primary-emphasis"
                          className="border border-primary-subtle px-2 py-1"
                        >
                          <i className="ti ti-book me-1"></i>
                          {subject}
                        </Badge>
                        <Badge
                          bg="info-subtle"
                          text="info-emphasis"
                          className="border border-info-subtle px-2 py-1"
                        >
                          {matType}
                        </Badge>
                      </div>

                      <div className="d-flex align-items-start mb-3">
                        <div className="me-3 fs-2 text-center flex-shrink-0" style={{ minWidth: '36px' }}>
                          {rawAttachment ? (
                            pdf ? (
                              <i className="ti ti-file-type-pdf text-danger"></i>
                            ) : (
                              <i className="ti ti-file-text text-secondary"></i>
                            )
                          ) : (
                            <i className="ti ti-file-off text-muted opacity-50"></i>
                          )}
                        </div>
                        <div className="overflow-hidden">
                          {chapter && (
                            <small className="text-primary fw-semibold d-block mb-1">
                              <i className="ti ti-bookmark me-1"></i>
                              {chapter}
                            </small>
                          )}
                          <h6 className="fw-bold text-dark mb-1 lh-base">{item.title}</h6>
                          {!isRichTextEmpty(item.description) && (
                            <p
                              className="text-muted small mb-0"
                              style={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {getRichTextPlainText(item.description)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <hr className="my-3 text-muted opacity-25" />
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <small className="text-muted">
                          <div>
                            <i className="ti ti-calendar me-1"></i>
                            {dateStr}
                          </div>
                          {fileSize && rawAttachment && (
                            <div className="mt-1">
                              <i className="ti ti-database me-1"></i>
                              {fileSize}
                            </div>
                          )}
                        </small>

                        <div className="d-flex align-items-center gap-2 flex-wrap justify-content-end">
                          {!isRichTextEmpty(item.description) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              className="px-3 rounded-pill fw-semibold"
                              onClick={() => setSelectedMaterial(item)}
                            >
                              Details
                            </Button>
                          )}
                          {fileUrl ? (
                            <a
                              href={fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              download={item.attachment_original_name || true}
                              className="btn btn-primary btn-sm px-3 rounded-pill fw-semibold d-inline-flex align-items-center"
                            >
                              <i className="ti ti-download me-1"></i> Download
                            </a>
                          ) : (
                            <Badge pill bg="light" text="muted" className="border px-2 py-1 fw-normal">
                              <i className="ti ti-ban me-1 opacity-50"></i> No Attachment
                            </Badge>
                          )}
                        </div>
                      </div>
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
            total={totalMaterials}
            loadedCount={materials.length}
            itemLabel="study materials"
            loadMoreError={loadMoreError}
            onRetry={retryLoadMore}
            onLoadMore={loadMore}
            className="mt-4 mb-2"
          />
        </>
      )}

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

export default ParentStudyMaterial;
