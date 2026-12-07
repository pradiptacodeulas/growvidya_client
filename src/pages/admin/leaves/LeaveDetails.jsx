import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Alert, Badge, Breadcrumb, Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { getServerBaseUrl } from '../../../utils/url.util';
import { confirmAction } from '../../../utils/confirmModal';
import {
  fetchLeaveByIdApi,
  updateLeaveStatusApi,
  updateLeaveDateStatusApi,
} from '../../../api/adminLeave.api';
import Avatar from '../../../components/common/Avatar';
import DataTable from '../../../components/common/DataTable';
import NoData from '../../../components/common/NoData';
import { decodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const formatLocalDate = (dateStr) => {
  if (!dateStr) return '—';
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts.map(Number);
    const dt = new Date(y, m - 1, d);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return clean;
};

const LeaveDetails = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);

  const [leave, setLeave] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const loadLeave = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchLeaveByIdApi(id);
      setLeave(res?.data?.leave || null);
    } catch (err) {
      console.error('Error fetching leave details:', err);
      toast.error('Failed to load leave details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      loadLeave();
    }
  }, [id, loadLeave]);

  // Handle overall leave approval/rejection
  const handleOverallStatusChange = async (targetStatus) => {
    const isApprove = Number(targetStatus) === 2;
    const confirmed = await confirmAction({
      title: isApprove ? 'Approve Entire Leave Application' : 'Reject Entire Leave Application',
      message: `Are you sure you want to ${isApprove ? 'approve' : 'reject'} all dates for this leave application?`,
      confirmText: isApprove ? 'Yes, Approve All' : 'Yes, Reject All',
      variant: isApprove ? 'success' : 'danger',
    });
    if (!confirmed) return;

    try {
      setProcessing(true);
      const res = await updateLeaveStatusApi(id, targetStatus);
      const notif = res?.data?.notification;
      if (notif?.pushSent) {
        toast.success(
          `Leave application ${isApprove ? 'approved' : 'rejected'} and push notification sent to applicant.`
        );
      } else if (notif?.quotaExhausted) {
        toast.success(
          `Leave application ${isApprove ? 'approved' : 'rejected'}. (Push quota exhausted — notice saved for user on reload).`
        );
      } else {
        toast.success(`Leave application ${isApprove ? 'approved' : 'rejected'} successfully.`);
      }
      loadLeave();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update leave status.');
    } finally {
      setProcessing(false);
    }
  };

  // Handle single date approval/rejection
  const handleDateStatusChange = async (dateId, targetStatus) => {
    const isApprove = Number(targetStatus) === 2;
    const confirmed = await confirmAction({
      title: isApprove ? 'Approve Leave Date' : 'Reject Leave Date',
      message: `Are you sure you want to ${isApprove ? 'approve' : 'reject'} this leave date?`,
      confirmText: isApprove ? 'Yes, Approve' : 'Yes, Reject',
      variant: isApprove ? 'success' : 'danger',
    });
    if (!confirmed) return;

    try {
      setProcessing(true);
      const res = await updateLeaveDateStatusApi(dateId, targetStatus);
      const notif = res?.data?.notification;
      if (notif?.pushSent) {
        toast.success(
          `Leave date ${isApprove ? 'approved' : 'rejected'} and push notification sent to applicant.`
        );
      } else if (notif?.quotaExhausted) {
        toast.success(
          `Leave date ${isApprove ? 'approved' : 'rejected'}. (Push quota exhausted — notice saved for user on reload).`
        );
      } else {
        toast.success(`Leave date ${isApprove ? 'approved' : 'rejected'} successfully.`);
      }
      loadLeave();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update date status.');
    } finally {
      setProcessing(false);
    }
  };

  const datesList = useMemo(() => {
    return (leave?.dates || []).map((d) => ({
      ...d,
      formatted_date: formatLocalDate(d.date),
      status_label:
        Number(d.status) === 2 ? 'Approved' : Number(d.status) === 3 ? 'Rejected' : 'Pending',
    }));
  }, [leave]);

  const dateColumns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '80px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'formatted_date',
        header: 'Leave Date',
        sortable: true,
        cell: ({ value }) => <span className="text-dark fw-semibold">{value}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '150px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const s = Number(value);
          if (s === 2) {
            return (
              <Badge
                bg="success-subtle"
                text="success-emphasis"
                className="border border-success-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-check me-1"></i>Approved
              </Badge>
            );
          }
          if (s === 3) {
            return (
              <Badge
                bg="danger-subtle"
                text="danger-emphasis"
                className="border border-danger-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-x me-1"></i>Rejected
              </Badge>
            );
          }
          return (
            <Badge
              bg="warning-subtle"
              text="warning-emphasis"
              className="border border-warning-subtle d-inline-flex align-items-center"
            >
              <i className="ti ti-clock me-1"></i>Pending
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Decision',
        width: '200px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => {
          const s = Number(row.status);
          return (
            <div className="d-inline-flex align-items-center gap-2">
              {s !== 2 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline-success"
                  className="d-inline-flex align-items-center"
                  disabled={processing}
                  onClick={() => {
                    if (leave?.is_quota_exceeded) {
                      toast.warning(
                        `Cannot approve: Maximum quota of ${leave.total_quota} day(s) for "${leave.leave_name || ''}" has been reached.`
                      );
                      return;
                    }
                    handleDateStatusChange(row.id, 2);
                  }}
                >
                  <i className="ti ti-check me-1"></i>Approve
                </Button>
              )}
              {s !== 3 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline-danger"
                  className="d-inline-flex align-items-center"
                  disabled={processing}
                  onClick={() => handleDateStatusChange(row.id, 3)}
                >
                  <i className="ti ti-x me-1"></i>Reject
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [leave?.is_quota_exceeded, leave?.total_quota, leave?.leave_name, processing]
  );

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status" />
        <p className="mt-2 text-muted">Loading leave details...</p>
      </div>
    );
  }

  if (!leave) {
    return (
      <div className="content py-5 text-center">
        <NoData
          title="Leave Record Not Found"
          message="The requested leave record could not be found."
          action={
            <Button as={Link} to="/admin/leaves" variant="primary" className="mt-3">
              Back to Applied Leaves
            </Button>
          }
        />
      </div>
    );
  }

  const documentUrl = leave.document
    ? leave.document.startsWith('http') || leave.document.startsWith('data:')
      ? leave.document
      : `${SERVER_BASE_URL}/${leave.document.replace(/^\//, '')}`
    : null;

  const effectiveStatus = Number(leave.leave_status ?? leave.status);
  const availableApprovalQuota = leave.remaining_approval_quota ?? leave.remaining_quota ?? 0;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Leave Application Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/leaves' }}>
              Applied Leaves
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Review Application</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          {effectiveStatus !== 2 && (
            <Button
              type="button"
              variant="success"
              className="d-inline-flex align-items-center"
              disabled={processing}
              onClick={() => handleOverallStatusChange(2)}
            >
              <i className="ti ti-circle-check me-1"></i>
              {datesList.length > 1 ? 'Approve All Dates' : 'Approve Leave'}
            </Button>
          )}
          {effectiveStatus !== 3 && (
            <Button
              type="button"
              variant="danger"
              className="d-inline-flex align-items-center"
              disabled={processing}
              onClick={() => handleOverallStatusChange(3)}
            >
              <i className="ti ti-circle-x me-1"></i>
              {datesList.length > 1 ? 'Reject All Dates' : 'Reject Leave'}
            </Button>
          )}
          <Button
            as={Link}
            to="/admin/leaves"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to List
          </Button>
        </Col>
      </Row>

      {/* Applicant Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-4">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 mb-3 border-bottom">
            <div className="d-flex align-items-center gap-3">
              <Avatar src={leave.person_picture} name={leave.person_name} size={52} />
              <div>
                <h5 className="mb-1 fw-bold text-dark">{leave.person_name || '—'}</h5>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <Badge bg="light" text="dark" className="border">
                    {leave.role_label ||
                      (Number(leave.role) === 2
                        ? 'Teacher'
                        : Number(leave.role) === 3
                        ? 'Driver'
                        : 'Staff')}
                  </Badge>
                  <span className="text-muted small">
                    Applied on {formatLocalDate(leave.created_date || leave.created_at)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              {effectiveStatus === 2 ? (
                <Badge
                  bg="success-subtle"
                  text="success-emphasis"
                  className="border border-success-subtle fs-6 px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-circle-check me-1"></i>Approved
                </Badge>
              ) : effectiveStatus === 3 ? (
                <Badge
                  bg="danger-subtle"
                  text="danger-emphasis"
                  className="border border-danger-subtle fs-6 px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-circle-x me-1"></i>Rejected
                </Badge>
              ) : (
                <Badge
                  bg="warning-subtle"
                  text="warning-emphasis"
                  className="border border-warning-subtle fs-6 px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-clock me-1"></i>Pending Review
                </Badge>
              )}
            </div>
          </div>

          <Row className="g-3">
            <Col md={4}>
              <span className="text-muted small d-block mb-1">Leave Type &amp; Category</span>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <span className="fw-semibold text-dark">{leave.leave_name || '—'}</span>
                {Number(leave.is_paid) === 0 ? (
                  <Badge
                    bg="warning-subtle"
                    text="warning-emphasis"
                    className="border border-warning-subtle"
                  >
                    Non-Paid
                  </Badge>
                ) : (
                  <Badge
                    bg="success-subtle"
                    text="success-emphasis"
                    className="border border-success-subtle"
                  >
                    Paid
                  </Badge>
                )}
              </div>
            </Col>

            <Col md={4}>
              <span className="text-muted small d-block mb-1">Duration</span>
              <span className="fw-semibold text-dark">
                {leave.duration_label ||
                  (Number(leave.duration) === 1
                    ? 'Full Day'
                    : Number(leave.duration) === 2
                    ? 'Half Day'
                    : 'Multiple')}
                {datesList.length > 0
                  ? ` (${datesList.length} ${datesList.length === 1 ? 'Day' : 'Days'})`
                  : ''}
              </span>
            </Col>

            <Col md={4}>
              <span className="text-muted small d-block mb-1">Supporting Document</span>
              {documentUrl ? (
                <Button
                  as="a"
                  href={documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outline-primary"
                  size="sm"
                  className="d-inline-flex align-items-center"
                >
                  <i className="ti ti-file-download me-1"></i>View / Download Document
                </Button>
              ) : (
                <span className="text-muted small">No document attached</span>
              )}
            </Col>

            <Col xs={12}>
              <span className="text-muted small d-block mb-1">Leave Balance &amp; Quota</span>
              <div className="d-flex align-items-center flex-wrap gap-2">
                <Badge bg="light" text="dark" className="border px-2 py-2 fw-normal">
                  Allowed Quota: <strong>{leave.total_quota ?? 0}</strong> Days
                </Badge>
                <Badge
                  bg="success-subtle"
                  text="success-emphasis"
                  className="border border-success-subtle px-2 py-2 fw-normal"
                >
                  Approved: <strong>{leave.approved_days ?? 0}</strong> Days
                </Badge>
                {Number(leave.pending_days || 0) > 0 && (
                  <Badge
                    bg="warning-subtle"
                    text="warning-emphasis"
                    className="border border-warning-subtle px-2 py-2 fw-normal"
                  >
                    Pending: <strong>{leave.pending_days}</strong> Days
                  </Badge>
                )}
                <Badge
                  bg={availableApprovalQuota > 0 ? 'primary-subtle' : 'danger-subtle'}
                  text={availableApprovalQuota > 0 ? 'primary-emphasis' : 'danger-emphasis'}
                  className={`border ${
                    availableApprovalQuota > 0 ? 'border-primary-subtle' : 'border-danger-subtle'
                  } px-2 py-2 fw-normal`}
                >
                  Available for Approval: <strong>{availableApprovalQuota}</strong> Days
                </Badge>
              </div>
            </Col>

            <Col xs={12}>
              <span className="text-muted small d-block mb-1">Reason for Absence</span>
              <div className="p-3 bg-light rounded border text-dark">
                {leave.leave_reason || 'No reason provided.'}
              </div>
            </Col>
          </Row>

          {leave.is_quota_exceeded && (
            <Alert variant="warning" className="d-flex align-items-center mb-0 mt-3">
              <i className="ti ti-alert-triangle fs-4 me-2 text-warning"></i>
              <div>
                <strong>Quota Limit Reached:</strong> This applicant has reached their maximum quota
                of {leave.total_quota} approved day(s) for {leave.leave_name || 'this leave type'}.
              </div>
            </Alert>
          )}
        </Card.Body>
      </Card>

      {/* Requested Leave Dates DataTable */}
      <DataTable
        title="Requested Leave Dates"
        subtitle="Approve or reject individual leave dates or use the top buttons to decide all dates at once."
        columns={dateColumns}
        data={datesList}
        loading={false}
        selectable={false}
        searchPlaceholder="Search by date or status..."
        emptyMessage="No individual date rows recorded for this leave application."
      />
    </div>
  );
};

export default LeaveDetails;
