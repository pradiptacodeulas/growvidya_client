import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { Badge, Breadcrumb, Button, Card, Col, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchNoticeByIdApi, deleteNoticeApi } from '../../../api/adminAnnouncement.api';
import { fetchTeacherNoticeByIdApi } from '../../../api/teacherAnnouncement.api';
import NoData from '../../../components/common/NoData';
import RichTextViewer from '../../../components/common/RichTextViewer';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { openNoticeCircularPdfInTab } from '../../../pdf/academicAndNoticePdf';

const RECIPIENT_NAMES = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  staff: 'Staff',
  admin: 'Admin',
  super_admin: 'Super Admin',
  'super admin': 'Super Admin',
  '1': 'Student',
  '2': 'Parent',
  '3': 'Teacher',
  '4': 'Admin',
  '5': 'Super Admin',
  '6': 'Staff',
  Student: 'Student',
  Parent: 'Parent',
  Teacher: 'Teacher',
  Admin: 'Admin',
  'Super Admin': 'Super Admin',
  Staff: 'Staff',
};

const ViewNotice = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isTeacher = pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';
  const listPath = isTeacher ? '/teacher/announcements/notices' : '/admin/announcement/notice';

  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadNotice = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const fetchFn = isTeacher ? fetchTeacherNoticeByIdApi : fetchNoticeByIdApi;
      const res = await fetchFn(id);
      const item = res?.data?.data || res?.data || res?.notice || null;
      setNotice(item);
    } catch (err) {
      console.error('Error loading notice details:', err);
      toast.error('Failed to load notice details.');
      setNotice(null);
    } finally {
      setLoading(false);
    }
  }, [id, isTeacher]);

  useEffect(() => {
    loadNotice();
  }, [loadNotice]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  const getRoleLabels = (item) => {
    if (!item) return [];
    const rawList =
      Array.isArray(item.target_roles) && item.target_roles.length > 0
        ? item.target_roles
        : Array.isArray(item.message_to)
        ? item.message_to
        : [];
    const seen = new Set();
    const result = [];
    for (const r of rawList) {
      const raw = String(r ?? '').trim();
      if (!raw || raw === '0') continue;
      const label = RECIPIENT_NAMES[raw] || RECIPIENT_NAMES[raw.toLowerCase()] || raw;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(label);
      }
    }
    return result;
  };

  const handleDeleteConfirm = async () => {
    if (!notice?.id) return;
    try {
      setDeleting(true);
      await deleteNoticeApi(notice.id);
      toast.success('Notice deleted successfully.');
      setDeleteModalOpen(false);
      navigate(listPath);
    } catch (err) {
      console.error('Error deleting notice:', err);
      toast.error('Failed to delete notice.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm">
          <Card.Body className="py-5 text-center">
            <Spinner animation="border" size="sm" variant="primary" className="me-2" />
            <span className="text-muted">Loading notice details...</span>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!notice) {
    return (
      <div className="content">
        <div className="mb-3">
          <Button
            as={Link}
            to={listPath}
            variant="outline-secondary"
            size="sm"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to Notice Board
          </Button>
        </div>
        <Card className="border-0 shadow-sm">
          <Card.Body className="py-5">
            <NoData
              title="Notice Not Found"
              message="The requested notice could not be found or may have been removed."
            />
          </Card.Body>
        </Card>
      </div>
    );
  }

  const isScheduled = Number(notice.status) === 3;
  const isInactive = Number(notice.status) === 2 || Number(notice.status) === 0;
  const roleLabels = getRoleLabels(notice);
  const scopeLabel =
    notice.target_type === 'class_section'
      ? 'Class & Section Targeted'
      : notice.target_type === 'specific_users'
      ? 'Specific Individuals'
      : 'Branch-Wide / Role Broadcast';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center gap-2 mb-1">
            <Button
              as={Link}
              to={listPath}
              variant="outline-secondary"
              size="sm"
              className="rounded-circle d-inline-flex align-items-center justify-content-center p-0"
              style={{ width: '32px', height: '32px' }}
              title="Back to Notice Board"
              aria-label="Back to Notice Board"
            >
              <i className="ti ti-arrow-left fs-6"></i>
            </Button>
            <h3 className="mb-0 fw-bold">Notice Details</h3>
          </div>
          <Breadcrumb className="mb-0 ms-1">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: listPath }}>
              Notice Board
            </Breadcrumb.Item>
            <Breadcrumb.Item active>View Notice</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            size="sm"
            className="d-inline-flex align-items-center"
            onClick={async () => {
              try {
                await openNoticeCircularPdfInTab({
                  notice,
                  recipients: getRoleLabels(notice),
                });
              } catch (err) {
                console.error('Notice PDF error:', err);
                toast.error('Failed to open notice PDF.');
              }
            }}
          >
            <i className="ti ti-file-type-pdf me-1"></i>Notice PDF (New Tab)
          </Button>
          <Button
            as={Link}
            to={listPath}
            variant="outline-secondary"
            size="sm"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to List
          </Button>

          {!isTeacher && (
            <>
              <Button
                as={Link}
                to={`${basePath}/announcement/notice/edit/${encodeParam(notice.id)}`}
                variant="primary"
                size="sm"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-edit-circle me-1"></i>Edit Notice
              </Button>
              <Button
                type="button"
                variant="outline-danger"
                size="sm"
                className="d-inline-flex align-items-center"
                onClick={() => setDeleteModalOpen(true)}
              >
                <i className="ti ti-trash-x me-1"></i>Delete
              </Button>
            </>
          )}
        </Col>
      </Row>

      {/* Main Content Layout */}
      <Row className="g-4">
        {/* Left Column: Notice Title & Full Message Body */}
        <Col xs={12} xl={8} lg={7}>
          <Card className="border-0 shadow-sm rounded-4 h-100 mb-0">
            <Card.Header className="bg-white border-bottom p-4">
              <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap">
                <div className="d-flex align-items-start gap-3">
                  <span
                    className="rounded-3 bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-speakerphone fs-4"></i>
                  </span>
                  <div>
                    <div className="d-flex align-items-center flex-wrap gap-2 mb-1">
                      {isScheduled ? (
                        <Badge
                          bg="info-subtle"
                          text="info-emphasis"
                          className="border border-info-subtle d-inline-flex align-items-center gap-1"
                        >
                          <i className="ti ti-clock-hour-4" style={{ fontSize: '0.75rem' }}></i>
                          <span>Scheduled</span>
                        </Badge>
                      ) : isInactive ? (
                        <Badge
                          bg="danger-subtle"
                          text="danger-emphasis"
                          className="border border-danger-subtle d-inline-flex align-items-center gap-1"
                        >
                          <i className="ti ti-circle-filled" style={{ fontSize: '0.5rem' }}></i>
                          <span>Inactive</span>
                        </Badge>
                      ) : (
                        <Badge
                          bg="success-subtle"
                          text="success"
                          className="border border-success-subtle d-inline-flex align-items-center gap-1"
                        >
                          <i className="ti ti-circle-filled" style={{ fontSize: '0.5rem' }}></i>
                          <span>Active</span>
                        </Badge>
                      )}
                      <Badge bg="light" text="secondary" className="border fw-medium">
                        <i className="ti ti-calendar-time me-1 text-primary"></i>
                        {isScheduled ? 'Scheduled For:' : 'Published:'}{' '}
                        {formatDateTime(notice.publish_on || notice.notice_date || notice.created_at)}
                      </Badge>
                    </div>
                    <h4 className="fw-bold text-dark mb-0 mt-1" style={{ lineHeight: 1.35 }}>
                      {notice.title}
                    </h4>
                  </div>
                </div>
              </div>
            </Card.Header>

            <Card.Body className="p-4">
              <h6
                className="text-uppercase text-muted small fw-bold mb-3"
                style={{ letterSpacing: '0.05em' }}
              >
                Announcement Content
              </h6>
              <RichTextViewer
                html={notice.message}
                emptyText="No additional message details provided."
                className="p-4 bg-light-subtle rounded-3 border text-dark"
                style={{ lineHeight: '1.8', fontSize: '14.5px', minHeight: '220px' }}
              />
            </Card.Body>
          </Card>
        </Col>

        {/* Right Column: Target Audience & Metadata */}
        <Col xs={12} xl={4} lg={5}>
          {/* Audience Card */}
          <Card className="border-0 shadow-sm rounded-4 mb-4">
            <Card.Header className="bg-white border-bottom py-3 px-4">
              <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-users text-primary fs-5"></i>
                <span>Target Audience</span>
              </h6>
            </Card.Header>
            <Card.Body className="p-4">
              <div className="mb-3">
                <div className="text-muted small mb-1">Audience Scope</div>
                <Badge
                  pill
                  bg="primary-subtle"
                  text="primary"
                  className="border border-primary-subtle px-3 py-2 fw-semibold"
                >
                  <i
                    className={`ti ${
                      notice.target_type === 'class_section'
                        ? 'ti-school'
                        : notice.target_type === 'specific_users'
                        ? 'ti-user-check'
                        : 'ti-building-broadcast-tower'
                    } me-1`}
                  ></i>
                  {scopeLabel}
                </Badge>
              </div>

              {notice.target_type === 'class_section' ? (
                <>
                  <div className="mb-3">
                    <div className="text-muted small mb-1">Targeted Classes</div>
                    <div className="d-flex flex-wrap gap-1">
                      {Array.isArray(notice.target_class_names) &&
                      notice.target_class_names.length > 0 ? (
                        notice.target_class_names.map((cls, idx) => (
                          <Badge
                            key={idx}
                            bg="light"
                            text="dark"
                            className="border px-2 py-1 fw-medium"
                          >
                            <i className="ti ti-school me-1 text-primary"></i>
                            {cls}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-dark fw-medium small">All Classes</span>
                      )}
                    </div>
                  </div>

                  <div className="mb-3">
                    <div className="text-muted small mb-1">Targeted Sections</div>
                    <div className="d-flex flex-wrap gap-1">
                      {Array.isArray(notice.target_section_names) &&
                      notice.target_section_names.length > 0 ? (
                        notice.target_section_names.map((sec, idx) => (
                          <Badge
                            key={idx}
                            bg="light"
                            text="dark"
                            className="border px-2 py-1 fw-medium"
                          >
                            Sec: {sec}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-dark fw-medium small">All Sections</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-muted small mb-1">Recipient Groups</div>
                    <div className="d-flex flex-wrap gap-1">
                      {(roleLabels.length > 0
                        ? roleLabels
                        : ['Student', 'Parent', 'Teacher']
                      ).map((r, idx) => (
                        <Badge
                          key={idx}
                          bg="secondary-subtle"
                          text="secondary"
                          className="border border-secondary-subtle px-2 py-1 fw-medium text-capitalize"
                        >
                          {r}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </>
              ) : notice.target_type === 'specific_users' ? (
                <div>
                  <div className="text-muted small mb-2">
                    Selected Recipients (
                    {Array.isArray(notice.target_user_ids) ? notice.target_user_ids.length : 0})
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {Array.isArray(notice.target_user_ids) && notice.target_user_ids.length > 0 ? (
                      notice.target_user_ids.map((u, idx) => {
                        const label =
                          typeof u === 'object' && u !== null
                            ? `${u.name || `User #${u.id}`}${
                                u.role_label || u.role ? ` (${u.role_label || u.role})` : ''
                              }`
                            : `User #${u}`;
                        return (
                          <Badge
                            key={idx}
                            pill
                            bg="info-subtle"
                            text="info-emphasis"
                            className="border border-info-subtle py-1 px-3 fw-medium"
                          >
                            <i className="ti ti-user me-1"></i>
                            {label}
                          </Badge>
                        );
                      })
                    ) : (
                      <span className="text-muted small">Specific Recipients</span>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-muted small mb-2">Targeted Roles</div>
                  <div className="d-flex flex-wrap gap-1">
                    {roleLabels.length > 0 ? (
                      roleLabels.map((lbl, idx) => (
                        <Badge
                          key={idx}
                          pill
                          bg="secondary-subtle"
                          text="secondary"
                          className="border border-secondary-subtle px-3 py-1 fw-medium"
                        >
                          <i className="ti ti-user-check me-1"></i>
                          {lbl}
                        </Badge>
                      ))
                    ) : (
                      <Badge
                        pill
                        bg="secondary-subtle"
                        text="secondary"
                        className="border border-secondary-subtle px-3 py-1 fw-medium"
                      >
                        All School Roles
                      </Badge>
                    )}
                  </div>
                </div>
              )}
            </Card.Body>
          </Card>

          {/* Schedule & Metadata Card */}
          <Card className="border-0 shadow-sm rounded-4 mb-0">
            <Card.Header className="bg-white border-bottom py-3 px-4">
              <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-info-circle text-primary fs-5"></i>
                <span>Schedule &amp; Metadata</span>
              </h6>
            </Card.Header>
            <Card.Body className="p-4">
              <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                <span className="text-muted small">Publish Date &amp; Time</span>
                <span className="fw-semibold text-dark small">
                  {formatDateTime(notice.publish_on || notice.notice_date || notice.created_at)}
                </span>
              </div>
              <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                <span className="text-muted small">Notice Date</span>
                <span className="fw-semibold text-dark small">
                  {formatDate(notice.notice_date || notice.publish_on || notice.created_at)}
                </span>
              </div>
              <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                <span className="text-muted small">Campus</span>
                <span className="fw-semibold text-dark small">
                  {notice.branch_name || 'All Campuses'}
                </span>
              </div>
              <div className="d-flex align-items-center justify-content-between pt-2">
                <span className="text-muted small">Created On</span>
                <span className="fw-semibold text-dark small">
                  {formatDate(notice.created_at || notice.notice_date)}
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Confirm Deletion Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Confirm Deletion</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete notice <strong>&ldquo;{notice.title}&rdquo;</strong>? This
          action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfirm} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Yes, Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ViewNotice;
