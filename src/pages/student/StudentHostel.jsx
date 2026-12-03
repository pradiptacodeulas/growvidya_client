import { useEffect, useState, useCallback } from 'react';
import { Badge, Button, Card, ListGroup, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentHostelApi } from '../../api/studentPortal.api';
import NoData from '../../components/common/NoData';

const formatDate = (val) => {
  if (!val) return '-';
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return String(val);
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const StudentHostel = () => {
  const [hostel, setHostel] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadHostel = useCallback(async ({ silent = false } = {}) => {
    try {
      setLoading(true);
      const res = await fetchStudentHostelApi();
      const data = res?.data?.data ?? res?.data ?? null;
      setHostel(data);
    } catch (err) {
      if (!silent) {
        toast.error(err?.message || 'Failed to load hostel details.');
      }
      setHostel(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadHostel({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadHostel]);

  const roomDisplay =
    hostel?.room_number !== undefined && hostel?.room_number !== null
      ? `Room ${hostel.room_number}`
      : 'Not Assigned';

  const detailRows = hostel
    ? [
        { label: 'Hostel Building', value: hostel.hostel_name || '-', bold: true },
        { label: 'Room Number', badge: hostel.room_number ?? '-' },
        {
          label: 'Academic Session',
          value: hostel.academic_year_name || hostel.academic_year || 'Current',
        },
        ...(hostel.created_at
          ? [{ label: 'Allocated On', value: formatDate(hostel.created_at) }]
          : []),
      ]
    : [];

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Hostel Allocation</h3>
          <p className="text-muted fs-14 mb-0">
            View your hostel residence status, assigned building, and room allocation details.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {!loading && (
            <Badge
              bg={hostel ? 'success' : 'light'}
              text={hostel ? undefined : 'dark'}
              className="fs-13 px-3 py-2"
            >
              {hostel ? 'Hostel Boarder' : 'Day Scholar'}
            </Badge>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadHostel()}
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

      {loading ? (
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5 text-muted fs-14">
            <Spinner animation="border" size="sm" className="me-2 text-primary" />
            Loading hostel details...
          </Card.Body>
        </Card>
      ) : !hostel ? (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <NoData
              title="Day Scholar — No Hostel Allocated"
              message="You are currently registered as a Day Scholar and do not have a hostel room assigned."
              imageHeight={120}
              py={4}
            />
          </Card.Body>
        </Card>
      ) : (
        /* Single Noticeable Hostel Container */
        <Card className="border-0 shadow-sm">
          <div className="bg-light border-bottom p-3 p-md-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <div className="text-muted fs-13 fw-semibold mb-1">Assigned Residence</div>
              <h4 className="fw-bold text-dark mb-2">{hostel.hostel_name || 'School Hostel'}</h4>
              <div className="d-flex align-items-center flex-wrap gap-2">
                <Badge bg="primary" className="fs-13 px-3 py-2">
                  {roomDisplay}
                </Badge>
                <Badge bg="success" className="fs-13 px-3 py-2">
                  Active Resident
                </Badge>
              </div>
            </div>

            <div className="text-md-end">
              <div className="text-muted fs-13">Academic Session</div>
              <span className="fw-bold text-dark fs-16">
                {hostel.academic_year_name || hostel.academic_year || 'Current'}
              </span>
            </div>
          </div>

          <ListGroup variant="flush">
            {detailRows.map((row) => (
              <ListGroup.Item
                key={row.label}
                className="py-3 px-3 px-md-4 d-flex align-items-center justify-content-between gap-3"
              >
                <span className="text-muted fs-14 fw-semibold">{row.label}</span>
                {row.badge !== undefined ? (
                  <Badge bg="light" text="dark" className="fs-13 px-2 py-1">
                    {row.badge}
                  </Badge>
                ) : (
                  <span className={`fs-14 ${row.bold ? 'fw-semibold text-dark' : 'text-dark'}`}>
                    {row.value}
                  </span>
                )}
              </ListGroup.Item>
            ))}
          </ListGroup>
        </Card>
      )}
    </div>
  );
};

export default StudentHostel;
