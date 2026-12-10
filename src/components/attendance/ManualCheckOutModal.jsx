import { useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { recordManualCheckOutApi } from '../../api/adminAttendance.api';
import { formatAttendanceTime, getCurrentHHmm } from '../../utils/attendanceTime.util';

/**
 * Reusable Admin modal to record a manual check-out time for a Teacher, Staff, or Student.
 */
const ManualCheckOutModal = ({ show, onHide, entityType, record, date, onSuccess }) => {
  const [timeValue, setTimeValue] = useState(getCurrentHHmm);
  const [submitting, setSubmitting] = useState(false);

  const entityId =
    entityType === 'teacher'
      ? record?.teacher_id ?? record?.id
      : entityType === 'staff'
      ? record?.user_id ?? record?.staff_id ?? record?.id
      : record?.student_id ?? record?.id;

  const displayName =
    record?.full_name ||
    `${record?.first_name || ''} ${record?.last_name || ''}`.trim() ||
    'Selected User';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!entityId) return;
    if (!timeValue) {
      toast.warning('Please select a check-out time.');
      return;
    }

    try {
      setSubmitting(true);
      await recordManualCheckOutApi(entityType, {
        entity_id: entityId,
        date,
        check_out_time: timeValue,
      });
      toast.success(`Check-out recorded for ${displayName}.`);
      onSuccess?.();
      onHide?.();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to record check-out time.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      show={show}
      onEnter={() => setTimeValue(getCurrentHHmm())}
      onHide={submitting ? undefined : onHide}
      centered
      size="sm"
    >
      <Form onSubmit={handleSubmit}>
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h6" className="fw-bold mb-0">
            <i className="ti ti-logout me-2 text-warning"></i>Record Check-Out
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="mb-3 small">
            <div className="fw-semibold text-dark">{displayName}</div>
            <div className="text-muted">
              Date: <span className="fw-medium text-dark">{date}</span>
              {record?.check_in_time ? (
                <>
                  {' · '}Check-in:{' '}
                  <span className="fw-medium text-dark">
                    {formatAttendanceTime(record.check_in_time)}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <Form.Group controlId="manualCheckOutTimeInput">
            <Form.Label className="fw-semibold small mb-1">Check-out Time</Form.Label>
            <Form.Control
              type="time"
              value={timeValue}
              onChange={(e) => setTimeValue(e.target.value)}
              required
              disabled={submitting}
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button variant="outline-secondary" size="sm" onClick={onHide} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="warning" size="sm" type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" />
                Saving...
              </>
            ) : (
              'Save Check-Out'
            )}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ManualCheckOutModal;
