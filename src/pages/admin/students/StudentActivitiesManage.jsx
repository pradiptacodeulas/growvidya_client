import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import apiClient from '../../../api/axios.config';
import {
  fetchStudentActivitiesListApi,
  deleteStudentActivityApi,
} from '../../../api/adminStudent.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
} from '../../../api/teacherAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import ImagePreviewModal from '../../../components/common/ImagePreviewModal';
import NoData from '../../../components/common/NoData';
import ActivityFormModal from '../../../components/students/ActivityFormModal';
import { confirmAction } from '../../../utils/confirmModal';
import { encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';

const PAGE_SIZE = 20;

const formatDisplayDate = (dateVal) => {
  if (!dateVal) return '-';
  const clean = String(dateVal).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts.map(Number);
    const dt = new Date(y, m - 1, d);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return clean;
};

const getStudentAvatar = (student) => {
  const pic = student?.picture;
  const gender = student?.gender || student?.gender_name;
  const fallback = gender === 'Female' || String(gender) === '2' ? femaleUser : maleUser;
  return resolveImageUrl(pic, fallback);
};

const StudentActivitiesManage = () => {
  const location = useLocation();
  const isTeacherPortal = location.pathname.startsWith('/teacher');
  const basePath = isTeacherPortal ? '/teacher' : '/admin';

  // Academic Dropdowns
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [loadingSections, setLoadingSections] = useState(false);

  // Filter State
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');

  // Infinite Scroll State for Activities List
  const [activitiesList, setActivitiesList] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalRecords, setTotalRecords] = useState(0);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const scrollContainerRef = useRef(null);
  const sentinelRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  // Add / Edit Activity Modal State
  const [formModal, setFormModal] = useState({
    show: false,
    mode: 'create',
    activity: null,
  });

  // Full-size Photo Preview Modal State
  const [previewModal, setPreviewModal] = useState({
    show: false,
    imageUrl: '',
    title: 'Activity Photo',
    subtitle: '',
  });

  const hasActiveFilters = Boolean(classId || sectionId || dateFilter || search.trim());

  // Load Classes
  const loadClasses = useCallback(async () => {
    try {
      if (isTeacherPortal) {
        const res = await fetchTeacherClassesApi();
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.classes)
          ? res.data.classes
          : [];
        setClasses(list);
      } else {
        const res = await apiClient.get('/admin/academics/classes');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setClasses(list);
      }
    } catch (err) {
      console.error('Failed to load classes:', err);
    }
  }, [isTeacherPortal]);

  useEffect(() => {
    let active = true;
    const initClasses = async () => {
      try {
        if (isTeacherPortal) {
          const res = await fetchTeacherClassesApi();
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.classes)
            ? res.data.classes
            : [];
          if (active) setClasses(list);
        } else {
          const res = await apiClient.get('/admin/academics/classes');
          const list = Array.isArray(res.data?.data) ? res.data.data : [];
          if (active) setClasses(list);
        }
      } catch (err) {
        console.error('Failed to load classes:', err);
      }
    };
    initClasses();
    return () => {
      active = false;
    };
  }, [isTeacherPortal]);

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  // Load Sections when Class changes
  useEffect(() => {
    if (!classId) return;
    let active = true;
    const loadSections = async () => {
      try {
        setLoadingSections(true);
        if (isTeacherPortal) {
          const res = await fetchTeacherSectionsApi(classId);
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.sections)
            ? res.data.sections
            : [];
          if (active) setSections(list);
        } else {
          const res = await apiClient.get('/admin/academics/sections', {
            params: { classId },
          });
          const list = Array.isArray(res.data?.data) ? res.data.data : [];
          if (active) setSections(list);
        }
      } catch {
        if (active) setSections([]);
      } finally {
        if (active) setLoadingSections(false);
      }
    };
    loadSections();
    return () => {
      active = false;
    };
  }, [classId, isTeacherPortal]);

  // Fetch Activities Batch (Server-Side Infinite Scroll)
  const fetchActivitiesBatch = useCallback(
    async (pageToFetch = 1, isAppend = false, customFilters = null) => {
      if (isAppend) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        requestIdRef.current += 1;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setHasMore(false);
        setLoadingActivities(true);
      }

      const activeReqId = requestIdRef.current;

      try {
        const activeClass =
          customFilters?.classId !== undefined ? customFilters.classId : classId;
        const activeSection =
          customFilters?.sectionId !== undefined ? customFilters.sectionId : sectionId;
        const activeDate =
          customFilters?.date !== undefined ? customFilters.date : dateFilter;
        const activeSearch =
          customFilters?.search !== undefined ? customFilters.search : search;

        const res = await fetchStudentActivitiesListApi({
          page: pageToFetch,
          limit: PAGE_SIZE,
          classId: activeClass,
          sectionId: activeSection,
          date: activeDate,
          search: (activeSearch || '').trim(),
        });

        if (activeReqId !== requestIdRef.current) return;

        const data = res?.data || {};
        const list = Array.isArray(data.activities) ? data.activities : [];
        const pagination = data.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : pageToFetch;
        const resolvedTotal =
          pagination?.total !== undefined ? Number(pagination.total) : list.length;
        const resolvedTotalPages = pagination?.totalPages
          ? Number(pagination.totalPages)
          : Math.max(1, Math.ceil(resolvedTotal / PAGE_SIZE));

        if (isAppend) {
          setActivitiesList((prev) => {
            const existingIds = new Set(prev.map((a) => Number(a.id)));
            const uniqueNew = list.filter((a) => !existingIds.has(Number(a.id)));
            return [...prev, ...uniqueNew];
          });
        } else {
          setActivitiesList(list);
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
          }
        }

        setPage(resolvedPage);
        setTotalRecords(resolvedTotal);
        setHasMore(resolvedPage < resolvedTotalPages && list.length > 0);
      } catch (err) {
        if (activeReqId !== requestIdRef.current) return;
        console.error('Failed to load student activities:', err);
        if (!isAppend) {
          setActivitiesList([]);
          setTotalRecords(0);
          setHasMore(false);
        }
        toast.error('Failed to load student activities.');
      } finally {
        if (activeReqId === requestIdRef.current) {
          if (isAppend) {
            loadingMoreRef.current = false;
            setLoadingMore(false);
          } else {
            setLoadingActivities(false);
          }
        }
      }
    },
    [classId, sectionId, dateFilter, search]
  );

  const fetchActivitiesBatchRef = useRef(fetchActivitiesBatch);
  useEffect(() => {
    fetchActivitiesBatchRef.current = fetchActivitiesBatch;
  }, [fetchActivitiesBatch]);

  // Initial load
  useEffect(() => {
    fetchActivitiesBatchRef.current(1, false);
  }, []);

  // Reload active branch data cleanly on branch switch
  useEffect(() => {
    const handleBranchChange = () => {
      loadClasses();
      setClassId('');
      setSections([]);
      setSectionId('');
      setLoadingSections(false);
      fetchActivitiesBatchRef.current(1, false, { classId: '', sectionId: '' });
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [loadClasses]);

  const loadMore = useCallback(() => {
    if (loadingActivities || loadingMoreRef.current || !hasMore) return;
    fetchActivitiesBatch(page + 1, true);
  }, [loadingActivities, hasMore, page, fetchActivitiesBatch]);

  // IntersectionObserver for Infinite Scroll
  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    const sentinelEl = sentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMore || loadingActivities) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      {
        root: rootEl,
        rootMargin: '120px',
        threshold: 0,
      }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasMore, loadingActivities, loadMore, activitiesList.length]);

  const handleTableScroll = useCallback(
    (e) => {
      if (loadingActivities || loadingMoreRef.current || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMore();
      }
    },
    [loadingActivities, hasMore, loadMore]
  );

  const handleClassChange = (val) => {
    setClassId(val);
    setSectionId('');
    if (!val) {
      setSections([]);
      setLoadingSections(false);
    }
    fetchActivitiesBatch(1, false, { classId: val, sectionId: '' });
  };

  const handleSectionChange = (val) => {
    setSectionId(val);
    fetchActivitiesBatch(1, false, { sectionId: val });
  };

  const handleDateChange = (e) => {
    const val = e.target.value;
    setDateFilter(val);
    fetchActivitiesBatch(1, false, { date: val });
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      fetchActivitiesBatch(1, false, { search: val });
    }, 350);
  };

  const handleResetFilters = () => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    setClassId('');
    setSections([]);
    setSectionId('');
    setLoadingSections(false);
    setDateFilter('');
    setSearch('');
    fetchActivitiesBatch(1, false, { classId: '', sectionId: '', date: '', search: '' });
  };

  const [batchDeleteTarget, setBatchDeleteTarget] = useState(null);
  const [deletingBatchScope, setDeletingBatchScope] = useState(null);

  const handleOpenCreateModal = () => {
    setFormModal({ show: true, mode: 'create', activity: null });
  };

  const handleOpenEditModal = (act) => {
    setFormModal({ show: true, mode: 'edit', activity: act });
  };

  const handleActivitySaved = ({ mode, activity: savedAct, appliedToBatch = false }) => {
    if (mode === 'edit' && !appliedToBatch && savedAct) {
      setActivitiesList((prev) =>
        prev.map((item) =>
          item.id === savedAct.id
            ? {
                ...item,
                date: savedAct.date ?? item.date,
                activity_description:
                  savedAct.activity_description ?? item.activity_description,
                activity_image: Object.prototype.hasOwnProperty.call(
                  savedAct,
                  'activity_image'
                )
                  ? savedAct.activity_image
                  : item.activity_image,
              }
            : item
        )
      );
      return;
    }
    fetchActivitiesBatch(1, false);
  };

  const executeDeleteActivity = async (act, scope = 'single') => {
    const actId = act?.id;
    if (!actId) return;

    setDeletingBatchScope(scope);
    try {
      const res = await deleteStudentActivityApi(actId, { scope });
      if (res?.success) {
        toast.success(res?.message || 'Activity deleted successfully.');
        setBatchDeleteTarget(null);

        if (scope === 'batch' && act.batch_id) {
          const deletedCount = Number(res?.data?.deletedCount || act.batch_count || 1);
          const nextList = activitiesList.filter((item) => item.batch_id !== act.batch_id);
          setActivitiesList(nextList);
          setTotalRecords((prev) => Math.max(0, prev - deletedCount));
          if (nextList.length === 0 && hasMore) {
            fetchActivitiesBatch(1, false);
          }
        } else {
          const nextList = activitiesList
            .filter((item) => item.id !== actId)
            .map((item) =>
              act.batch_id && item.batch_id === act.batch_id
                ? { ...item, batch_count: Math.max(1, Number(item.batch_count || 1) - 1) }
                : item
            );
          setActivitiesList(nextList);
          setTotalRecords((prev) => Math.max(0, prev - 1));
          if (nextList.length === 0 && hasMore) {
            fetchActivitiesBatch(1, false);
          }
        }
      } else {
        toast.error(res?.message || 'Failed to delete activity.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Failed to delete activity.');
    } finally {
      setDeletingBatchScope(null);
    }
  };

  const handleDeleteActivity = async (act) => {
    if (act?.batch_id && Number(act?.batch_count) > 1) {
      setBatchDeleteTarget(act);
      return;
    }

    const confirmed = await confirmAction({
      title: 'Delete Activity',
      message: 'Are you sure you want to delete this activity?',
      confirmText: 'Yes, Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    await executeDeleteActivity(act, 'single');
  };

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || cls.name,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name,
      })),
    [sections]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Student Activities</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/students` }}>
              Students
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Student Activities</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="primary"
            onClick={handleOpenCreateModal}
            className="d-inline-flex align-items-center gap-1"
          >
            <i className="ti ti-plus"></i>
            <span>Add Activity</span>
          </Button>
        </Col>
      </Row>

      {/* Unified Activities List Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white p-3">
          <Row className="g-3 align-items-end">
            <Col xs={12} sm={6} md={2}>
              <Form.Group controlId="activities-class-select">
                <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                <AppSelect
                  inputId="activities-class-select"
                  options={classOptions}
                  value={
                    classOptions.find((opt) => String(opt.value) === String(classId)) ||
                    null
                  }
                  onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  placeholder="All Classes"
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={2}>
              <Form.Group controlId="activities-section-select">
                <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                <AppSelect
                  inputId="activities-section-select"
                  options={sectionOptions}
                  value={
                    sectionOptions.find(
                      (opt) => String(opt.value) === String(sectionId)
                    ) || null
                  }
                  onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                  placeholder="All Sections"
                  isDisabled={!classId}
                  isLoading={loadingSections}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={2}>
              <Form.Group controlId="activities-date-input">
                <Form.Label className="fw-semibold mb-1">Date</Form.Label>
                <Form.Control
                  type="date"
                  value={dateFilter}
                  onChange={handleDateChange}
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={hasActiveFilters ? 4 : 6}>
              <Form.Group controlId="activities-search-input">
                <Form.Label className="fw-semibold mb-1">Search</Form.Label>
                <InputGroup>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search student or activity..."
                    value={search}
                    onChange={handleSearchChange}
                  />
                </InputGroup>
              </Form.Group>
            </Col>

            {hasActiveFilters && (
              <Col xs={12} md={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={handleResetFilters}
                  className="w-100"
                >
                  Reset
                </Button>
              </Col>
            )}
          </Row>
        </Card.Header>

        <div className="px-3 py-2 bg-light border-bottom">
          <span className="small text-muted">
            Showing <strong>{activitiesList.length}</strong> of{' '}
            <strong>{totalRecords}</strong> recorded activities
          </span>
        </div>

        <Card.Body className="p-0">
          {loadingActivities ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="text-muted">Loading activities...</span>
            </div>
          ) : activitiesList.length === 0 ? (
            <div className="text-center pb-4">
              <NoData
                title="No Activities Found"
                message={
                  hasActiveFilters
                    ? 'No student activities match your filters.'
                    : 'No student activities have been recorded yet.'
                }
                imageHeight={110}
                py={4}
              />
              {!hasActiveFilters && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleOpenCreateModal}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <i className="ti ti-plus"></i>
                  <span>Add Activity</span>
                </Button>
              )}
            </div>
          ) : (
            <div
              ref={scrollContainerRef}
              onScroll={handleTableScroll}
              style={{ maxHeight: '65vh', overflowY: 'auto', overflowX: 'auto' }}
            >
              <Table striped bordered hover className="align-middle mb-0">
                <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                  <tr>
                    <th className="ps-3">Date</th>
                    <th>Student</th>
                    <th>Class &amp; Section</th>
                    <th>Activity Description</th>
                    <th style={{ width: '76px' }} className="text-center">
                      Photo
                    </th>
                    <th className="text-end pe-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activitiesList.map((act) => {
                    const fullName =
                      act.full_name ||
                      `${act.first_name || ''} ${act.last_name || ''}`.trim() ||
                      'Student';
                    const photoUrl = act.activity_image
                      ? resolveImageUrl(act.activity_image)
                      : null;

                    return (
                      <tr key={act.id}>
                        <td className="ps-3 text-nowrap">
                          {formatDisplayDate(act.date)}
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar
                              src={getStudentAvatar(act)}
                              name={fullName}
                              size={34}
                              rounded={true}
                              className="rounded-circle border flex-shrink-0"
                            />
                            <div>
                              <Link
                                to={`${basePath}/students/${encodeParam(act.student_id)}`}
                                className="fw-semibold text-dark text-decoration-none d-block"
                              >
                                {fullName}
                              </Link>
                              <small className="text-muted">
                                Adm: {act.admission_number || '-'} | Roll:{' '}
                                {act.roll_number || '-'}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span>
                            {act.class_name || '-'}{' '}
                            {act.section_name ? `(${act.section_name})` : ''}
                          </span>
                          {act.batch_id && Number(act.batch_count) > 1 && (
                            <Badge
                              bg="primary-subtle"
                              text="primary"
                              className="ms-2 fw-medium"
                              title={`Sent as part of a bulk batch to ${act.batch_count} students`}
                            >
                              Bulk ({act.batch_count})
                            </Badge>
                          )}
                        </td>
                        <td>{act.activity_description}</td>
                        <td className="text-center">
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt={`${fullName} activity`}
                              onClick={() =>
                                setPreviewModal({
                                  show: true,
                                  imageUrl: photoUrl,
                                  title: `${fullName} — Activity Photo`,
                                  subtitle: `${formatDisplayDate(act.date)} • ${act.activity_description || ''}`,
                                })
                              }
                              className="rounded border"
                              style={{
                                width: '48px',
                                height: '48px',
                                objectFit: 'cover',
                                cursor: 'pointer',
                              }}
                            />
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="text-end pe-3">
                          <Stack
                            direction="horizontal"
                            gap={2}
                            className="justify-content-end"
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-secondary"
                              onClick={() => handleOpenEditModal(act)}
                              title="Edit"
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-danger"
                              onClick={() => handleDeleteActivity(act)}
                              title="Delete"
                            >
                              <i className="ti ti-trash"></i>
                            </Button>
                          </Stack>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>

              {/* Infinite scroll sentinel & status */}
              <div
                ref={sentinelRef}
                className={
                  loadingMore || hasMore ? 'text-center py-2 text-muted small' : ''
                }
              >
                {loadingMore ? (
                  <span className="d-inline-flex align-items-center gap-2">
                    <Spinner animation="border" size="sm" variant="primary" />
                    Loading more activities...
                  </span>
                ) : hasMore ? (
                  <span>Scroll down to load more activities...</span>
                ) : null}
              </div>
            </div>
          )}
        </Card.Body>

        {!loadingActivities && activitiesList.length > 0 && (
          <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-2">
            <span className="text-muted small">
              Loaded <strong>{activitiesList.length}</strong> of{' '}
              <strong>{totalRecords || activitiesList.length}</strong>{' '}
              {(totalRecords || activitiesList.length) === 1 ? 'activity' : 'activities'}
            </span>
          </Card.Footer>
        )}
      </Card>

      <ActivityFormModal
        show={formModal.show}
        mode={formModal.mode}
        activity={formModal.activity}
        classes={classes}
        isTeacherPortal={isTeacherPortal}
        onHide={() => setFormModal((prev) => ({ ...prev, show: false }))}
        onSaved={handleActivitySaved}
        onPreviewImage={(info) =>
          setPreviewModal({
            show: true,
            imageUrl: info?.imageUrl || '',
            title: info?.title || 'Activity Photo',
            subtitle: info?.subtitle || '',
          })
        }
      />

      <ImagePreviewModal
        show={previewModal.show}
        onHide={() => setPreviewModal((prev) => ({ ...prev, show: false }))}
        imageUrl={previewModal.imageUrl}
        title={previewModal.title}
        subtitle={previewModal.subtitle}
      />

      <Modal
        show={Boolean(batchDeleteTarget)}
        onHide={() => !deletingBatchScope && setBatchDeleteTarget(null)}
        centered
      >
        <Modal.Header closeButton={!deletingBatchScope}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Bulk Activity
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">
            This activity was sent in bulk to{' '}
            <strong>{batchDeleteTarget?.batch_count} students</strong> on{' '}
            <strong>{formatDisplayDate(batchDeleteTarget?.date)}</strong>.
          </p>
          <p className="text-muted small mb-0">
            Choose whether to delete it only for{' '}
            <strong>
              {batchDeleteTarget?.full_name ||
                `${batchDeleteTarget?.first_name || ''} ${batchDeleteTarget?.last_name || ''}`.trim()}
            </strong>{' '}
            or for all <strong>{batchDeleteTarget?.batch_count} students</strong> in this batch.
          </p>
        </Modal.Body>
        <Modal.Footer className="flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setBatchDeleteTarget(null)}
            disabled={Boolean(deletingBatchScope)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline-danger"
            onClick={() => executeDeleteActivity(batchDeleteTarget, 'single')}
            disabled={Boolean(deletingBatchScope)}
          >
            {deletingBatchScope === 'single' && (
              <Spinner animation="border" size="sm" className="me-2" />
            )}
            This Student Only
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => executeDeleteActivity(batchDeleteTarget, 'batch')}
            disabled={Boolean(deletingBatchScope)}
          >
            {deletingBatchScope === 'batch' && (
              <Spinner animation="border" size="sm" className="me-2" />
            )}
            All {batchDeleteTarget?.batch_count} Students
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudentActivitiesManage;
