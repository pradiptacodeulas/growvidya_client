import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchTeacherLeaveByIdApi } from '../../../api/teacherLeave.api';
import { getServerBaseUrl } from '../../../utils/url.util';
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

const TeacherLeaveDetails = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);

  const [leave, setLeave] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadLeave = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchTeacherLeaveByIdApi(id);
      setLeave(res?.data?.leave || res?.leave || null);
    } catch (err) {
      console.error('Error fetching teacher leave details:', err);
      toast.error('Failed to load leave application details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      loadLeave();
    }
  }, [id, loadLeave]);

  useEffect(() => {
    const handleRefresh = () => {
      if (id) loadLeave();
    };
    window.addEventListener('growvidya:leave_status_updated', handleRefresh);
    return () => {
      window.removeEventListener('growvidya:leave_status_updated', handleRefresh);
    };
  }, [id, loadLeave]);

  const datesList = useMemo(() => {
    const rawDates =
      Array.isArray(leave?.dates) && leave.dates.length > 0
        ? leave.dates
        : leave?.leave_date
        ? [
            {
              id: leave.id,
              date: leave.leave_date,
              status: leave.leave_status ?? leave.status ?? 1,
            },
          ]
        : [];

    return rawDates.map((d) => ({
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
        width: '90px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'formatted_date',
        header: 'Leave Date',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-dark fw-semibold small">{value}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '180px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const s = Number(value);
          if (s === 2) {
            return (
              <Badge
                bg="success-subtle"
                text="success"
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
                text="danger"
                className="border border-danger-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-x me-1"></i>Rejected
              </Badge>
            );
          }
          return (
            <Badge
              bg="warning-subtle"
              text="dark"
              className="border border-warning-subtle d-inline-flex align-items-center"
            >
              <i className="ti ti-clock me-1"></i>Pending
            </Badge>
          );
        },
      },
    ],
    []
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
            <Link to="/teacher/leaves/my-leaves" className="btn btn-primary mt-3">
              Back to My Leaves
            </Link>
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

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Leave Application Details</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/teacher/leaves/my-leaves">My Leaves</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Leave Details
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Link
            to="/teacher/leaves/my-leaves"
            className="btn btn-outline-secondary d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to My Leaves
          </Link>
          <Link
            to="/teacher/leaves/apply"
            className="btn btn-primary d-inline-flex align-items-center"
          >
            <i className="ti ti-square-rounded-plus me-2"></i>Apply Leave
          </Link>
        </Col>
      </Row>

      {/* Summary Card */}
      <Card className="border shadow-sm mb-4">
        <Card.Body className="p-4">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 mb-3 border-bottom">
            <div>
              <div className="d-flex align-items-center gap-2 mb-1">
                <h5 className="mb-0 fw-bold text-dark">{leave.leave_name || '—'}</h5>
                {Number(leave.is_paid) === 0 ? (
                  <Badge
                    bg="warning-subtle"
                    text="dark"
                    className="border border-warning-subtle"
                  >
                    Non-Paid
                  </Badge>
                ) : (
                  <Badge
                    bg="success-subtle"
                    text="success"
                    className="border border-success-subtle"
                  >
                    Paid
                  </Badge>
                )}
              </div>
              <span className="text-muted small">
                Submitted on {formatLocalDate(leave.created_date || leave.created_at)}
              </span>
            </div>

            <div>
              {effectiveStatus === 2 ? (
                <Badge
                  bg="success-subtle"
                  text="success"
                  className="border border-success-subtle px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-circle-check me-1"></i>Approved
                </Badge>
              ) : effectiveStatus === 3 ? (
                <Badge
                  bg="danger-subtle"
                  text="danger"
                  className="border border-danger-subtle px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-circle-x me-1"></i>Rejected
                </Badge>
              ) : (
                <Badge
                  bg="warning-subtle"
                  text="dark"
                  className="border border-warning-subtle px-3 py-2 d-inline-flex align-items-center"
                >
                  <i className="ti ti-clock me-1"></i>Pending Review
                </Badge>
              )}
            </div>
          </div>

          <Row className="g-3">
            <Col md={4}>
              <span className="text-muted small d-block mb-1">Duration</span>
              <span className="fw-semibold text-dark">
                {leave.duration_label ||
                  (Number(leave.duration) === 3
                    ? 'Multiple'
                    : Number(leave.duration) === 2
                    ? 'Half Day'
                    : 'Full Day')}
                {datesList.length > 0
                  ? ` (${datesList.length} ${datesList.length === 1 ? 'Day' : 'Days'})`
                  : ''}
              </span>
            </Col>

            <Col md={4}>
              <span className="text-muted small d-block mb-1">Supporting Document</span>
              {documentUrl ? (
                <a
                  href={documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline-primary btn-sm d-inline-flex align-items-center"
                >
                  <i className="ti ti-file-download me-1"></i>View / Download Document
                </a>
              ) : (
                <span className="text-muted small">No document attached</span>
              )}
            </Col>

            {leave.total_quota !== undefined && (
              <Col md={12}>
                <span className="text-muted small d-block mb-1">Leave Balance &amp; Quota</span>
                <div className="d-flex align-items-center flex-wrap gap-2">
                  <Badge bg="light" text="dark" className="border px-3 py-2 fw-normal">
                    Allowed Quota: <strong>{leave.total_quota ?? 0}</strong> Days
                  </Badge>
                  <Badge
                    bg="light"
                    text="success"
                    className="border border-success-subtle px-3 py-2 fw-normal"
                  >
                    Approved: <strong>{leave.approved_days ?? 0}</strong> Days
                  </Badge>
                  {Number(leave.pending_days || 0) > 0 && (
                    <Badge
                      bg="light"
                      text="dark"
                      className="border border-warning-subtle px-3 py-2 fw-normal"
                    >
                      Pending: <strong>{leave.pending_days}</strong> Days
                    </Badge>
                  )}
                  <Badge
                    bg="light"
                    text={(leave.remaining_quota ?? 0) > 0 ? 'primary' : 'danger'}
                    className={`border px-3 py-2 fw-normal ${
                      (leave.remaining_quota ?? 0) > 0
                        ? 'border-primary-subtle'
                        : 'border-danger-subtle'
                    }`}
                  >
                    Remaining Balance: <strong>{leave.remaining_quota ?? 0}</strong> Days
                  </Badge>
                </div>
              </Col>
            )}

            <Col md={12}>
              <span className="text-muted small d-block mb-1">Reason for Absence</span>
              <div className="p-3 bg-light rounded border text-dark small">
                {leave.leave_reason || leave.reason || 'No reason provided.'}
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Requested Leave Dates DataTable */}
      <DataTable
        title="Applied Leave Dates"
        subtitle="Status breakdown for each requested leave date."
        columns={dateColumns}
        data={datesList}
        loading={false}
        selectable={false}
        searchPlaceholder="Search by date or status..."
        emptyMessage="No leave dates found."
      />
    </div>
  );
};

export default TeacherLeaveDetails;
