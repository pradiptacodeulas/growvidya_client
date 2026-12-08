import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import {
  fetchSchoolSupportTickets,
  createSchoolSupportTicket,
} from '../../../api/supportTicket.api';

const CATEGORY_LABELS = {
  technical: 'Technical Issue',
  billing: 'Billing & Payments',
  subscription: 'Subscription & Plan',
  hardware_rfid: 'Attendance Machine / RFID',
  feature_request: 'Feature Request',
  other: 'Other Inquiry',
};

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const CATEGORY_FILTER_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'technical', label: 'Technical Issue' },
  { value: 'billing', label: 'Billing & Payments' },
  { value: 'subscription', label: 'Subscription & Plan' },
  { value: 'hardware_rfid', label: 'Attendance Machine / RFID' },
  { value: 'feature_request', label: 'Feature Request' },
  { value: 'other', label: 'Other Inquiry' },
];

const PRIORITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All Priorities' },
  { value: 'low', label: 'Low Priority' },
  { value: 'medium', label: 'Medium Priority' },
  { value: 'high', label: 'High Priority' },
  { value: 'urgent', label: 'Urgent Priority' },
];

const TICKET_CATEGORY_OPTIONS = [
  { value: 'technical', label: 'Technical Issue' },
  { value: 'billing', label: 'Billing & Payments' },
  { value: 'subscription', label: 'Subscription & Plan' },
  { value: 'hardware_rfid', label: 'Attendance Machine / RFID' },
  { value: 'feature_request', label: 'Feature Request' },
  { value: 'other', label: 'Other Inquiry' },
];

const TICKET_PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const PRIORITY_BADGES = {
  low: { label: 'Low', bg: 'secondary-subtle', text: 'secondary-emphasis', border: 'border-secondary-subtle' },
  medium: { label: 'Medium', bg: 'info-subtle', text: 'info-emphasis', border: 'border-info-subtle' },
  high: { label: 'High', bg: 'warning-subtle', text: 'warning-emphasis', border: 'border-warning-subtle' },
  urgent: { label: 'Urgent', bg: 'danger-subtle', text: 'danger-emphasis', border: 'border-danger-subtle' },
};

const STATUS_BADGES = {
  open: { label: 'Open', bg: 'primary-subtle', text: 'primary-emphasis', border: 'border-primary-subtle' },
  in_progress: { label: 'In Progress', bg: 'warning-subtle', text: 'warning-emphasis', border: 'border-warning-subtle' },
  resolved: { label: 'Resolved', bg: 'success-subtle', text: 'success-emphasis', border: 'border-success-subtle' },
  closed: { label: 'Closed', bg: 'secondary-subtle', text: 'secondary-emphasis', border: 'border-secondary-subtle' },
};

const HelpSupport = () => {
  const navigate = useNavigate();

  const [tickets, setTickets] = useState([]);
  const [counts, setCounts] = useState({
    total_tickets: 0,
    open_tickets: 0,
    in_progress_tickets: 0,
    resolved_tickets: 0,
    closed_tickets: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Raise Ticket Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    subject: '',
    category: 'technical',
    priority: 'medium',
    message: '',
  });
  const [attachmentFile, setAttachmentFile] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const loadTickets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchSchoolSupportTickets({
        search: debouncedSearch || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        page,
        limit,
      });

      const payload = res?.data || {};
      setTickets(Array.isArray(payload.tickets) ? payload.tickets : []);
      setCounts({
        total_tickets: Number(payload.total_tickets || 0),
        open_tickets: Number(payload.open_tickets || 0),
        in_progress_tickets: Number(payload.in_progress_tickets || 0),
        resolved_tickets: Number(payload.resolved_tickets || 0),
        closed_tickets: Number(payload.closed_tickets || 0),
      });

      if (res?.pagination) {
        setPagination({
          page: Number(res.pagination.page || page),
          limit: Number(res.pagination.limit || limit),
          total: Number(res.pagination.total || 0),
          totalPages: Math.max(1, Number(res.pagination.totalPages || 1)),
        });
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to load support tickets');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, priorityFilter, categoryFilter, page, limit]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const handleSwMessage = (event) => {
      if (
        event.data?.type === 'GROWVIDYA_PUSH_RECEIVED' &&
        event.data?.payload?.data?.category === 'support_ticket'
      ) {
        loadTickets();
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, [loadTickets]);

  const handleOpenCreateModal = () => {
    setFormData({
      subject: '',
      category: 'technical',
      priority: 'medium',
      message: '',
    });
    setAttachmentFile(null);
    setShowCreateModal(true);
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!formData.subject.trim()) {
      toast.warning('Please enter a subject for your ticket');
      return;
    }
    if (!formData.message.trim()) {
      toast.warning('Please describe your issue in detail');
      return;
    }

    try {
      setSubmitting(true);
      const payload = new FormData();
      payload.append('subject', formData.subject.trim());
      payload.append('category', formData.category);
      payload.append('priority', formData.priority);
      payload.append('message', formData.message.trim());
      if (attachmentFile) {
        payload.append('attachment', attachmentFile);
      }

      const created = await createSchoolSupportTicket(payload);
      toast.success('Support ticket raised successfully!');
      setShowCreateModal(false);
      if (created?.id) {
        navigate(`/admin/help-support/${created.id}`);
      } else {
        loadTickets();
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to raise support ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Help &amp; Support</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Help &amp; Support Tickets
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            className="d-flex align-items-center gap-1"
            onClick={loadTickets}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-refresh"></i>
            )}
            <span>Refresh</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            className="d-flex align-items-center gap-1"
            onClick={handleOpenCreateModal}
          >
            <i className="ti ti-plus"></i>
            <span>Raise Support Ticket</span>
          </Button>
        </Col>
      </Row>

      {/* KPI Summary Cards */}
      <Row className="g-3 mb-4">
        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 border shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted mb-1 small fw-medium">Total Tickets</p>
                <h4 className="mb-0 fw-bold">{counts.total_tickets}</h4>
              </div>
              <div
                className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded-circle"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-ticket fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 border shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted mb-1 small fw-medium">Open Tickets</p>
                <h4 className="mb-0 fw-bold text-primary">{counts.open_tickets}</h4>
              </div>
              <div
                className="d-inline-flex align-items-center justify-content-center bg-info-subtle text-info rounded-circle"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-alert-circle fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 border shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted mb-1 small fw-medium">In Progress</p>
                <h4 className="mb-0 fw-bold text-warning">{counts.in_progress_tickets}</h4>
              </div>
              <div
                className="d-inline-flex align-items-center justify-content-center bg-warning-subtle text-warning rounded-circle"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-clock-hour-4 fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 border shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted mb-1 small fw-medium">Resolved / Closed</p>
                <h4 className="mb-0 fw-bold text-success">
                  {counts.resolved_tickets + counts.closed_tickets}
                </h4>
              </div>
              <div
                className="d-inline-flex align-items-center justify-content-center bg-success-subtle text-success rounded-circle"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-circle-check fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Filters & Tickets Table Card */}
      <Card className="border shadow-sm">
        <Card.Header className="bg-white border-bottom py-3">
          <Row className="g-2 align-items-center">
            <Col lg={4} md={6}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search by Ticket # or Subject..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </InputGroup>
            </Col>

            <Col lg={2} md={6}>
              <AppSelect
                options={STATUS_FILTER_OPTIONS}
                value={STATUS_FILTER_OPTIONS.find((o) => o.value === statusFilter) || STATUS_FILTER_OPTIONS[0]}
                isClearable={false}
                isSearchable={false}
                onChange={(opt) => {
                  setStatusFilter(opt ? opt.value : 'all');
                  setPage(1);
                }}
              />
            </Col>

            <Col lg={3} md={6}>
              <AppSelect
                options={CATEGORY_FILTER_OPTIONS}
                value={CATEGORY_FILTER_OPTIONS.find((o) => o.value === categoryFilter) || CATEGORY_FILTER_OPTIONS[0]}
                isClearable={false}
                onChange={(opt) => {
                  setCategoryFilter(opt ? opt.value : 'all');
                  setPage(1);
                }}
              />
            </Col>

            <Col lg={3} md={6}>
              <AppSelect
                options={PRIORITY_FILTER_OPTIONS}
                value={PRIORITY_FILTER_OPTIONS.find((o) => o.value === priorityFilter) || PRIORITY_FILTER_OPTIONS[0]}
                isClearable={false}
                isSearchable={false}
                onChange={(opt) => {
                  setPriorityFilter(opt ? opt.value : 'all');
                  setPage(1);
                }}
              />
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="ps-3">Ticket #</th>
                <th>Subject</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Last Update</th>
                <th>Status</th>
                <th>Created On</th>
                <th className="text-end pe-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-5">
                    <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                    <span className="text-muted">Loading support tickets...</span>
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-5">
                    <div className="mb-2">
                      <i className="ti ti-headset fs-1 text-muted"></i>
                    </div>
                    <h6 className="mb-1">No Support Tickets Found</h6>
                    <p className="text-muted small mb-3">
                      Need assistance with your school portal, billing, or hardware? Raise a support ticket and our team will assist you.
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleOpenCreateModal}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Raise Support Ticket
                    </Button>
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const pBadge = PRIORITY_BADGES[t.priority] || PRIORITY_BADGES.medium;
                  const sBadge = STATUS_BADGES[t.status] || STATUS_BADGES.open;
                  return (
                    <tr key={t.id}>
                      <td className="ps-3">
                        <Link
                          to={`/admin/help-support/${t.id}`}
                          className="fw-semibold text-primary font-monospace text-decoration-none"
                        >
                          {t.ticket_number}
                        </Link>
                      </td>
                      <td>
                        <Link
                          to={`/admin/help-support/${t.id}`}
                          className="fw-semibold text-dark text-decoration-none d-block text-truncate"
                          style={{ maxWidth: '280px' }}
                          title={t.subject}
                        >
                          {t.subject}
                        </Link>
                        <div className="text-muted small">
                          {t.branch_name ? `Branch: ${t.branch_name} • ` : ''}
                          {Number(t.message_count || 1)} message{Number(t.message_count || 1) === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td>
                        <Badge bg="light" text="dark" className="border">
                          {CATEGORY_LABELS[t.category] || t.category}
                        </Badge>
                      </td>
                      <td>
                        <Badge bg={pBadge.bg} text={pBadge.text} className={`border ${pBadge.border}`}>
                          {pBadge.label}
                        </Badge>
                      </td>
                      <td>
                        <div className="small">{formatDateTime(t.last_reply_at || t.updated_at)}</div>
                        {t.last_reply_by === 'saas_admin' ? (
                          <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle mt-1">
                            Support Replied
                          </Badge>
                        ) : (
                          <Badge bg="light" text="dark" className="border mt-1">
                            Awaiting Support
                          </Badge>
                        )}
                      </td>
                      <td>
                        <Badge bg={sBadge.bg} text={sBadge.text} className={`border ${sBadge.border}`}>
                          {sBadge.label}
                        </Badge>
                      </td>
                      <td className="text-muted small">{formatDateTime(t.created_at)}</td>
                      <td className="text-end pe-3">
                        <Button
                          as={Link}
                          to={`/admin/help-support/${t.id}`}
                          size="sm"
                          variant="outline-primary"
                        >
                          <i className="ti ti-message-dots me-1"></i>
                          View / Reply
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        {/* Pagination Footer */}
        {pagination.total > 0 && (
          <TablePaginationFooter
            page={pagination.page}
            limit={limit}
            total={pagination.total}
            totalPages={pagination.totalPages}
            onPageChange={(nextPage) => setPage(nextPage)}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
            pageSizeOptions={[10, 25, 50]}
            itemLabel="tickets"
            loading={loading}
          />
        )}
      </Card>

      {/* Raise Support Ticket Modal */}
      <Modal
        show={showCreateModal}
        onHide={() => {
          if (!submitting) setShowCreateModal(false);
        }}
        size="lg"
        centered
      >
        <Modal.Header closeButton={!submitting} className="border-bottom">
          <Modal.Title as="h5" className="fw-bold">
            <i className="ti ti-headset text-primary me-2"></i>
            Raise New Support Ticket
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleCreateTicket}>
          <Modal.Body>
            <Row className="g-3">
              <Col xs={12}>
                <Form.Group controlId="supportTicketSubject">
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Brief summary of the issue or request"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="supportTicketCategory">
                  <Form.Label className="fw-semibold">
                    Category <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="supportTicketCategory"
                    options={TICKET_CATEGORY_OPTIONS}
                    value={
                      TICKET_CATEGORY_OPTIONS.find((o) => o.value === formData.category) ||
                      TICKET_CATEGORY_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, category: opt ? opt.value : 'technical' })
                    }
                    isClearable={false}
                    isSearchable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="supportTicketPriority">
                  <Form.Label className="fw-semibold">
                    Priority <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="supportTicketPriority"
                    options={TICKET_PRIORITY_OPTIONS}
                    value={
                      TICKET_PRIORITY_OPTIONS.find((o) => o.value === formData.priority) ||
                      TICKET_PRIORITY_OPTIONS[1]
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, priority: opt ? opt.value : 'medium' })
                    }
                    isClearable={false}
                    isSearchable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="supportTicketDescription">
                  <Form.Label className="fw-semibold">
                    Description <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={5}
                    placeholder="Describe your issue in detail, including any steps or error messages..."
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="supportTicketAttachment">
                  <Form.Label className="fw-semibold">
                    Attachment (Optional Screenshot or Document)
                  </Form.Label>
                  <Form.Control
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                    onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                  />
                  <Form.Text className="text-muted">
                    Supported formats: JPG, PNG, WEBP, PDF, DOC, DOCX, XLS, CSV (Max 10MB)
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer className="border-top gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowCreateModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Submitting...
                </>
              ) : (
                'Submit Ticket'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default HelpSupport;
