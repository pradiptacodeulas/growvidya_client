import React, { useState, useEffect, useCallback, useRef } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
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
import {
  fetchSchoolSupportTicketById,
  replyToSchoolSupportTicket,
  updateSchoolSupportTicketStatus,
} from '../../../api/supportTicket.api';
import { resolveImageUrl } from '../../../utils/url.util';

const CATEGORY_LABELS = {
  technical: 'Technical Issue',
  billing: 'Billing & Payments',
  subscription: 'Subscription & Plan',
  hardware_rfid: 'Attendance Machine / RFID',
  feature_request: 'Feature Request',
  other: 'Other Inquiry',
};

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

const SupportTicketDetails = () => {
  const { id } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showCloseConfirmModal, setShowCloseConfirmModal] = useState(false);
  const fileInputRef = useRef(null);
  const threadEndRef = useRef(null);

  const loadTicket = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchSchoolSupportTicketById(id);
      setTicket(data);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to load support ticket');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const handleSwMessage = (event) => {
      if (
        event.data?.type === 'GROWVIDYA_PUSH_RECEIVED' &&
        event.data?.payload?.data?.category === 'support_ticket'
      ) {
        const pushedId = event.data?.payload?.data?.ticketId;
        if (!pushedId || String(pushedId) === String(id)) {
          loadTicket();
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, [loadTicket, id]);

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() && !attachmentFile) {
      toast.warning('Please enter a message or select a file to attach');
      return;
    }

    try {
      setSendingReply(true);
      const formData = new FormData();
      if (replyText.trim()) {
        formData.append('message', replyText.trim());
      }
      if (attachmentFile) {
        formData.append('attachment', attachmentFile);
      }

      const updated = await replyToSchoolSupportTicket(id, formData);
      setTicket(updated);
      setReplyText('');
      setAttachmentFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      toast.success('Reply sent successfully');
      setTimeout(() => {
        threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleTicketStatus = async (targetStatus) => {
    if (targetStatus === 'open') {
      const confirmed = await confirmAction({
        title: 'Reopen Support Ticket',
        message: `Are you sure you want to reopen ticket ${ticket?.ticket_number || ''}?`,
        confirmText: 'Yes, Reopen Ticket',
        variant: 'primary',
      });
      if (!confirmed) return;
    }
    try {
      setUpdatingStatus(true);
      const updated = await updateSchoolSupportTicketStatus(id, targetStatus);
      setTicket(updated);
      setShowCloseConfirmModal(false);
      toast.success(
        targetStatus === 'closed' ? 'Support ticket closed' : 'Support ticket reopened'
      );
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to update ticket status');
    } finally {
      setUpdatingStatus(false);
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

  if (loading) {
    return (
      <div className="content">
        <Card className="border shadow-sm">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="text-muted">Loading ticket conversation...</span>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="content">
        <Card className="border shadow-sm">
          <Card.Body className="text-center py-5">
            <h5 className="mb-2">Support Ticket Not Found</h5>
            <Button as={Link} to="/admin/help-support" variant="primary" size="sm">
              Back to Help &amp; Support
            </Button>
          </Card.Body>
        </Card>
      </div>
    );
  }

  const pBadge = PRIORITY_BADGES[ticket.priority] || PRIORITY_BADGES.medium;
  const sBadge = STATUS_BADGES[ticket.status] || STATUS_BADGES.open;
  const messages = Array.isArray(ticket.messages) ? ticket.messages : [];

  return (
    <div className="content">
      {/* Top Breadcrumb & Actions */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center flex-wrap gap-2 mb-1">
            <Button as={Link} to="/admin/help-support" size="sm" variant="light" className="border">
              <i className="ti ti-arrow-left me-1"></i>
              Back
            </Button>
            <Badge bg="light" text="dark" className="border font-monospace">
              {ticket.ticket_number}
            </Badge>
            <Badge bg={sBadge.bg} text={sBadge.text} className={`border ${sBadge.border}`}>
              {sBadge.label}
            </Badge>
            <Badge bg={pBadge.bg} text={pBadge.text} className={`border ${pBadge.border}`}>
              {pBadge.label} Priority
            </Badge>
          </div>
          <h3 className="mb-0 mt-2 fw-bold">{ticket.subject}</h3>
        </Col>

        <Col xs="auto" className="d-flex align-items-center gap-2">
          <Button
            type="button"
            variant="outline-primary"
            onClick={loadTicket}
            disabled={loading}
          >
            <i className="ti ti-refresh me-1"></i>
            Refresh
          </Button>
          {ticket.status !== 'closed' ? (
            <Button
              type="button"
              variant="outline-danger"
              onClick={() => setShowCloseConfirmModal(true)}
              disabled={updatingStatus}
            >
              <i className="ti ti-circle-x me-1"></i>
              Close Ticket
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline-primary"
              onClick={() => handleToggleTicketStatus('open')}
              disabled={updatingStatus}
            >
              <i className="ti ti-rotate-clockwise me-1"></i>
              Reopen Ticket
            </Button>
          )}
        </Col>
      </Row>

      <Row className="g-3">
        {/* Conversation Thread Column */}
        <Col xl={8} lg={7}>
          <Card className="border shadow-sm mb-3">
            <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
              <h6 className="mb-0 fw-bold">
                <i className="ti ti-messages text-primary me-2"></i>
                Conversation Thread ({messages.length})
              </h6>
              <span className="text-muted small">
                Created {formatDateTime(ticket.created_at)}
              </span>
            </Card.Header>

            <Card.Body
              style={{ maxHeight: '560px', overflowY: 'auto', backgroundColor: '#f8fafc' }}
            >
              {messages.map((msg) => {
                const isSupport = msg.sender_type === 'saas_admin';
                const fileUrl = msg.attachment_url ? resolveImageUrl(msg.attachment_url) : null;
                return (
                  <div
                    key={msg.id}
                    className={`d-flex mb-3 ${isSupport ? 'justify-content-start' : 'justify-content-end'}`}
                  >
                    <div
                      className={`p-3 rounded-3 shadow-sm border ${
                        isSupport
                          ? 'bg-white border-primary-subtle'
                          : 'bg-primary-subtle border-primary-subtle'
                      }`}
                      style={{ maxWidth: '82%', minWidth: '260px' }}
                    >
                      <div className="d-flex align-items-center justify-content-between gap-3 mb-2 border-bottom pb-1">
                        <div className="d-flex align-items-center gap-2">
                          <span className="fw-bold small text-dark">
                            {msg.sender_name}
                          </span>
                          {isSupport ? (
                            <Badge bg="primary">Growvidya Support</Badge>
                          ) : (
                            <Badge bg="secondary">School Admin</Badge>
                          )}
                        </div>
                        <span className="text-muted small">
                          {formatDateTime(msg.created_at)}
                        </span>
                      </div>

                      <div
                        className="text-dark"
                        style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                      >
                        {msg.message}
                      </div>

                      {fileUrl && (
                        <div className="mt-2 pt-2 border-top">
                          <Button
                            as="a"
                            href={fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            size="sm"
                            variant="light"
                            className="border d-inline-flex align-items-center gap-1 text-primary"
                          >
                            <i className="ti ti-paperclip"></i>
                            <span>{msg.attachment_name || 'View Attachment'}</span>
                            <i className="ti ti-external-link ms-1"></i>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={threadEndRef} />
            </Card.Body>

            {/* Reply Composer */}
            <Card.Footer className="bg-white border-top p-3">
              {ticket.status === 'closed' ? (
                <Alert variant="secondary" className="mb-0 d-flex align-items-center justify-content-between">
                  <div>
                    <i className="ti ti-lock me-2"></i>
                    This ticket is currently closed. Reopen the ticket if you need further assistance.
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => handleToggleTicketStatus('open')}
                    disabled={updatingStatus}
                  >
                    Reopen Ticket
                  </Button>
                </Alert>
              ) : (
                <Form onSubmit={handleSendReply}>
                  <Form.Group className="mb-2" controlId="supportReplyTextarea">
                    <Form.Control
                      as="textarea"
                      rows={3}
                      placeholder="Write your reply to Growvidya Support..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                  </Form.Group>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div className="d-flex align-items-center gap-2">
                      <Form.Control
                        ref={fileInputRef}
                        type="file"
                        size="sm"
                        style={{ maxWidth: '280px' }}
                        accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                      {attachmentFile && (
                        <Button
                          type="button"
                          size="sm"
                          variant="light"
                          className="border text-danger"
                          onClick={() => {
                            setAttachmentFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={sendingReply}
                    >
                      {sendingReply ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-2" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <i className="ti ti-send me-1"></i>
                          Send Reply
                        </>
                      )}
                    </Button>
                  </div>
                </Form>
              )}
            </Card.Footer>
          </Card>
        </Col>

        {/* Ticket Info Sidebar */}
        <Col xl={4} lg={5}>
          <Card className="border shadow-sm">
            <Card.Header className="bg-white border-bottom py-3">
              <h6 className="mb-0 fw-bold">
                <i className="ti ti-info-circle text-primary me-2"></i>
                Ticket Details
              </h6>
            </Card.Header>
            <Card.Body>
              <ListGroup variant="flush">
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Ticket Number</span>
                  <span className="fw-bold font-monospace">{ticket.ticket_number}</span>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Status</span>
                  <Badge bg={sBadge.bg} text={sBadge.text} className={`border ${sBadge.border}`}>
                    {sBadge.label}
                  </Badge>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Priority</span>
                  <Badge bg={pBadge.bg} text={pBadge.text} className={`border ${pBadge.border}`}>
                    {pBadge.label}
                  </Badge>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Category</span>
                  <span className="fw-medium">
                    {CATEGORY_LABELS[ticket.category] || ticket.category}
                  </span>
                </ListGroup.Item>
                {ticket.branch_name && (
                  <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                    <span className="text-muted">Branch</span>
                    <span className="fw-medium">{ticket.branch_name}</span>
                  </ListGroup.Item>
                )}
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Raised By</span>
                  <span className="fw-medium">{ticket.created_by_name || 'School Admin'}</span>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Assigned Support Agent</span>
                  <span className="fw-medium">
                    {ticket.assigned_admin_name || 'Support Team'}
                  </span>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Created At</span>
                  <span className="small">{formatDateTime(ticket.created_at)}</span>
                </ListGroup.Item>
                <ListGroup.Item className="px-0 d-flex justify-content-between align-items-center">
                  <span className="text-muted">Last Activity</span>
                  <span className="small">
                    {formatDateTime(ticket.last_reply_at || ticket.updated_at)}
                  </span>
                </ListGroup.Item>
              </ListGroup>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Close Ticket Confirmation Modal */}
      <Modal
        show={showCloseConfirmModal}
        onHide={() => {
          if (!updatingStatus) setShowCloseConfirmModal(false);
        }}
        centered
      >
        <Modal.Header closeButton={!updatingStatus} className="border-bottom">
          <Modal.Title as="h5" className="fw-bold">
            <i className="ti ti-alert-triangle text-danger me-2"></i>
            Close Support Ticket
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2 text-dark">
            Are you sure you want to close ticket{' '}
            <span className="fw-bold font-monospace">{ticket.ticket_number}</span>?
          </p>
          <div className="p-3 bg-light rounded border mb-3">
            <div className="fw-semibold text-dark">{ticket.subject}</div>
            <div className="text-muted small mt-1">
              {CATEGORY_LABELS[ticket.category] || ticket.category}
            </div>
          </div>
          <p className="text-muted small mb-0">
            Closing this ticket marks your request as completed. You can reopen it anytime later if you need additional assistance.
          </p>
        </Modal.Body>
        <Modal.Footer className="border-top gap-2">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setShowCloseConfirmModal(false)}
            disabled={updatingStatus}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => handleToggleTicketStatus('closed')}
            disabled={updatingStatus}
          >
            {updatingStatus ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Closing...
              </>
            ) : (
              <>
                <i className="ti ti-circle-x me-1"></i>
                Yes, Close Ticket
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default SupportTicketDetails;
