/**
 * Authoritative static ENUM option lists matching the MySQL library schema
 * in growvidya_server/models/librarySetting.model.js.
 *
 * Zero network dependency — dropdowns populate immediately on first render
 * and can never remain blank due to transient API failures.
 */

export const MEMBER_TYPE_OPTIONS = Object.freeze([
  { id: 'STUDENT', label: 'Student' },
  { id: 'TEACHER', label: 'Teacher' },
  { id: 'STAFF', label: 'Staff' },
]);

export const AUTHOR_ROLE_OPTIONS = Object.freeze([
  { id: 'PRIMARY', label: 'Primary' },
  { id: 'CO_AUTHOR', label: 'Co Author' },
  { id: 'EDITOR', label: 'Editor' },
  { id: 'TRANSLATOR', label: 'Translator' },
]);

export const ACQUISITION_TYPE_OPTIONS = Object.freeze([
  { id: 'PURCHASE', label: 'Purchase' },
  { id: 'DONATION', label: 'Donation' },
  { id: 'SCHOOL_TRANSFER', label: 'School Transfer' },
  { id: 'SPECIMEN', label: 'Specimen' },
]);

export const ACQUISITION_STATUS_OPTIONS = Object.freeze([
  { id: 'REQUESTED', label: 'Requested' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'ORDERED', label: 'Ordered' },
  { id: 'PARTIALLY_RECEIVED', label: 'Partially Received' },
  { id: 'RECEIVED', label: 'Received' },
  { id: 'CANCELLED', label: 'Cancelled' },
]);

export const COPY_CONDITION_OPTIONS = Object.freeze([
  { id: 'NEW', label: 'New' },
  { id: 'GOOD', label: 'Good' },
  { id: 'FAIR', label: 'Fair' },
  { id: 'POOR', label: 'Poor' },
  { id: 'DAMAGED', label: 'Damaged' },
]);

export const AVAILABILITY_STATUS_OPTIONS = Object.freeze([
  { id: 'AVAILABLE', label: 'Available' },
  { id: 'ISSUED', label: 'Issued' },
  { id: 'RESERVED_HOLD', label: 'Reserved Hold' },
  { id: 'UNDER_REPAIR', label: 'Under Repair' },
  { id: 'LOST', label: 'Lost' },
  { id: 'WEEDED', label: 'Weeded' },
]);

export const EDITABLE_AVAILABILITY_OPTIONS = Object.freeze(
  AVAILABILITY_STATUS_OPTIONS.filter((o) => o.id !== 'ISSUED' && o.id !== 'RESERVED_HOLD')
);

export const MEMBERSHIP_STATUS_OPTIONS = Object.freeze([
  { id: 'ACTIVE', label: 'Active' },
  { id: 'SUSPENDED', label: 'Suspended' },
  { id: 'CLEARED', label: 'Cleared' },
]);

export const RETURN_CONDITION_OPTIONS = Object.freeze([
  { id: 'GOOD', label: 'Good' },
  { id: 'FAIR', label: 'Fair' },
  { id: 'DAMAGED', label: 'Damaged' },
  { id: 'LOST', label: 'Lost' },
]);

export const LOAN_STATUS_OPTIONS = Object.freeze([
  { id: 'ISSUED', label: 'Issued' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'RETURNED', label: 'Returned' },
  { id: 'DAMAGED_RETURN', label: 'Damaged Return' },
  { id: 'LOST_REPORTED', label: 'Lost Reported' },
]);

export const RESERVATION_STATUS_OPTIONS = Object.freeze([
  { id: 'QUEUED', label: 'Queued' },
  { id: 'READY_FOR_PICKUP', label: 'Ready For Pickup' },
  { id: 'FULFILLED', label: 'Fulfilled' },
  { id: 'EXPIRED', label: 'Expired' },
  { id: 'CANCELLED', label: 'Cancelled' },
]);

export const FINE_TYPE_OPTIONS = Object.freeze([
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'DAMAGE', label: 'Damage' },
  { id: 'LOST_BOOK', label: 'Lost Book' },
]);

export const FINE_STATUS_OPTIONS = Object.freeze([
  { id: 'UNPAID', label: 'Unpaid' },
  { id: 'PARTIAL', label: 'Partial' },
  { id: 'PAID', label: 'Paid' },
  { id: 'WAIVED', label: 'Waived' },
]);

export const AUDIT_STATUS_OPTIONS = Object.freeze([
  { id: 'IN_PROGRESS', label: 'In Progress' },
  { id: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]);

export const SCAN_RESULT_OPTIONS = Object.freeze([
  { id: 'PRESENT', label: 'Present' },
  { id: 'MISSING', label: 'Missing' },
  { id: 'MISPLACED_SHELF', label: 'Misplaced Shelf' },
  { id: 'DAMAGED_FOUND', label: 'Damaged Found' },
]);

export const RECORD_STATUS_OPTIONS = Object.freeze([
  { id: '1', label: 'Active' },
  { id: '2', label: 'Inactive' },
]);

export const LIBRARIAN_ROLE_TYPE_OPTIONS = Object.freeze([
  { id: 'TEACHER', label: 'Teacher' },
  { id: 'STAFF', label: 'Staff / Admin' },
]);

/**
 * Helper to find a static option object by its `id` (or return [] for Typeahead `selected`).
 */
export const findOptionById = (options, value) => {
  if (value === undefined || value === null || value === '') return [];
  const target = String(value);
  const found = (options || []).find((opt) => String(opt.id) === target);
  return found ? [found] : [];
};
