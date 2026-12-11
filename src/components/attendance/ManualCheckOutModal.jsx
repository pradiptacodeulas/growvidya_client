import { useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  recordManualCheckOutApi,
  recordStudentBulkCheckOutApi,
} from '../../api/adminAttendance.api';
import {
  recordTeacherStudentCheckOutApi,
  recordTeacherStudentBulkCheckOutApi,
} from '../../api/teacherAttendance.api';
import { formatAttendanceTime, getCurrentHHmm } from '../../utils/attendanceTime.util';

const extractHHmmFromValue = (val) => {
  if (!val) return getCurrentHHmm();
  const str = String(val).trim();
  const match = str.match(/(\d{2}):(\d{2})/);
  if (match) return `${match[1]}:${match[2]}`;
  return getCurrentHHmm();
};

/**
 * Reusable Admin & Teacher modal to record manual check-out time
 * for a single Teacher/Staff/Student or a bulk selection of Students.
 */
const ManualCheckOutModal = ({
  show,
  onHide,
  entityType = 'student',
  record = null,
  bulkRecords = null,
  date,
  isTeacher = false,
  onSuccess,
}) => {
  const [timeValue, setTimeValue] = useState(getCurrentHHmm);
  const [notesValue, setNotesValue] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isBulk = Array.isArray(bulkRecords) && bulkRecords.length > 0;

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

  const isEditingExisting = Boolean(!isBulk && record?.check_out_time);

  const handleEnter = () => {
    setTimeValue(isEditingExisting ? extractHHmmFromValue(record?.check_out_time) : getCurrentHHmm());
    setNotesValue('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isBulk && !entityId) return;
    if (!timeValue) {
      toast.warning('Please select a check-out time.');
      return;
    }

    try {
      setSubmitting(true);
      if (isBulk) {
        const studentIds = bulkRecords
          .map((r) => r?.student_id ?? r?.id)
          .filter((id) => id !== undefined && id !== null && id !== '');
        const payload = {
          student_ids: studentIds,
          date,
          check_out_time: timeValue,
          ...(notesValue.trim() ? { notes: notesValue.trim() } : {}),
        };
        const res = isTeacher
          ? await recordTeacherStudentBulkCheckOutApi(payload)
          : await recordStudentBulkCheckOutApi(payload);
        const checkedOutCount = Number(res?.data?.summary?.checked_out || 0);
        const skippedCount =
          Number(res?.data?.summary?.skipped_already_checked_out || 0) +
          Number(res?.data?.summary?.skipped_absent || 0);
        if (checkedOutCount > 0) {
          toast.success(
            res?.message ||
              `Check-out recorded for ${checkedOutCount} student(s)${
                skippedCount > 0 ? ` (${skippedCount} skipped)` : ''
              }.`
          );
        } else {
          toast.info(res?.message || 'No eligible students were checked out.');
        }
      } else if (isTeacher && entityType === 'student') {
        const res = await recordTeacherStudentCheckOutApi({
          student_id: entityId,
          date,
          check_out_time: timeValue,
          ...(notesValue.trim() ? { notes: notesValue.trim() } : {}),
        });
        toast.success(`Check-out recorded for ${displayName}.`);
        onSuccess?.(res?.data || res);
        onHide?.();
        return;
      } else {
        const res = await recordManualCheckOutApi(entityType, {
          entity_id: entityId,
          ...(entityType === 'student' ? { student_id: entityId } : {}),
          date,
          check_out_time: timeValue,
          allow_overwrite: true,
          ...(notesValue.trim() ? { notes: notesValue.trim() } : {}),
        });
        toast.success(
          isEditingExisting
            ? `Check-out updated for ${displayName}.`
            : `Check-out recorded for ${displayName}.`
        );
        onSuccess?.(res?.data || res);
        onHide?.();
        return;
      }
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
      onEnter={handleEnter}
      onHide={submitting ? undefined : onHide}
      centered
      size="sm"
    >
      <Form onSubmit={handleSubmit}>
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h6" className="fw-bold mb-0">
            <i className="ti ti-logout me-2 text-warning"></i>
            {isBulk
              ? `Bulk Check-Out (${bulkRecords.length})`
              : isEditingExisting
              ? 'Update Check-Out'
              : 'Record Check-Out'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="mb-3 small">
            {isBulk ? (
              <>
                <div className="fw-semibold text-dark">
                  {bulkRecords.length} selected {bulkRecords.length === 1 ? 'student' : 'students'}
                </div>
                <div className="text-muted">
                  Date: <span className="fw-medium text-dark">{date}</span>
                </div>
              </>
            ) : (
              <>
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
              </>
            )}
          </div>

          <Form.Group controlId="manualCheckOutTimeInput" className="mb-3">
            <Form.Label className="fw-semibold small mb-1">Check-out Time</Form.Label>
            <Form.Control
              type="time"
              value={timeValue}
              onChange={(e) => setTimeValue(e.target.value)}
              required
              disabled={submitting}
            />
          </Form.Group>

          {entityType === 'student' && (
            <Form.Group controlId="manualCheckOutNotesInput">
              <Form.Label className="fw-semibold small mb-1">Notes (Optional)</Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g., Picked up by parent"
                value={notesValue}
                onChange={(e) => setNotesValue(e.target.value)}
                disabled={submitting}
              />
            </Form.Group>
          )}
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
            ) : isBulk ? (
              `Check Out (${bulkRecords.length})`
            ) : isEditingExisting ? (
              'Update Check-Out'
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
