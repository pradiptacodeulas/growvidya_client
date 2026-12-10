/**
 * Helpers for the branch attendance timing, working days, and geofence fields.
 * Field contract: latitude, longitude, geo_address, attendance_radius_m,
 * gps_max_accuracy_m, late_after ("HH:mm"|null), staff_late_after ("HH:mm"|null),
 * working_days ("1,2,..."), geo_attendance_enabled (0|1).
 */

export const RADIUS_MIN = 20;
export const RADIUS_MAX = 2000;
export const ACCURACY_MIN = 10;
export const ACCURACY_MAX = 500;

export const DEFAULT_BRANCH_LOCATION = {
  latitude: null,
  longitude: null,
  geo_address: '',
  attendance_radius_m: 150,
  gps_max_accuracy_m: 100,
  late_after: '',
  staff_late_after: '',
  working_days: '1,2,3,4,5,6',
  geo_attendance_enabled: 0,
};

const toNullableNumber = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const hasCoordinates = (v) =>
  toNullableNumber(v?.latitude) !== null && toNullableNumber(v?.longitude) !== null;

/**
 * Maps a branch object (from the API) to the picker value shape.
 */
export const pickBranchLocation = (branch = {}) => {
  const b = branch || {};
  const radius = toNullableNumber(b.attendance_radius_m);
  const accuracy = toNullableNumber(b.gps_max_accuracy_m);
  const enabled =
    b.geo_attendance_enabled === undefined || b.geo_attendance_enabled === null
      ? DEFAULT_BRANCH_LOCATION.geo_attendance_enabled
      : Number(b.geo_attendance_enabled) === 1
        ? 1
        : 0;
  return {
    latitude: toNullableNumber(b.latitude),
    longitude: toNullableNumber(b.longitude),
    geo_address: b.geo_address || '',
    attendance_radius_m: radius ?? DEFAULT_BRANCH_LOCATION.attendance_radius_m,
    gps_max_accuracy_m: accuracy ?? DEFAULT_BRANCH_LOCATION.gps_max_accuracy_m,
    late_after: b.late_after ? String(b.late_after).slice(0, 5) : '',
    staff_late_after: b.staff_late_after ? String(b.staff_late_after).slice(0, 5) : '',
    working_days: b.working_days ? String(b.working_days) : DEFAULT_BRANCH_LOCATION.working_days,
    geo_attendance_enabled: enabled,
  };
};

/**
 * Parses "1,2,3" into a sorted unique array of ISO day numbers (1..7).
 */
export const parseWorkingDays = (str) =>
  Array.from(
    new Set(
      String(str || '')
        .split(',')
        .map((d) => Number(String(d).trim()))
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    )
  ).sort((a, b) => a - b);

/**
 * Returns an error message string, or null when the value is valid.
 */
export const validateBranchLocation = (value) => {
  const v = value || {};

  // Always validate optional late cutoffs (when provided) and working days
  const teacherLate = String(v.late_after || '').trim().slice(0, 5);
  if (teacherLate && !/^([01]\d|2[0-3]):[0-5]\d$/.test(teacherLate)) {
    return 'Please enter a valid "Teacher Late After" time (HH:mm).';
  }
  const staffLate = String(v.staff_late_after || '').trim().slice(0, 5);
  if (staffLate && !/^([01]\d|2[0-3]):[0-5]\d$/.test(staffLate)) {
    return 'Please enter a valid "Staff Late After" time (HH:mm).';
  }
  if (parseWorkingDays(v.working_days).length === 0) {
    return 'Please select at least one working day.';
  }

  const enabled = Number(v.geo_attendance_enabled) === 1;

  // When Teacher App GPS attendance is switched off, geofence coordinates/radius are optional
  if (!enabled) {
    return null;
  }

  const lat = toNullableNumber(v.latitude);
  const lng = toNullableNumber(v.longitude);

  if (lat === null || lng === null) {
    return 'Please pin the campus location on the map (or turn off Attendance Location).';
  }
  if (lat < -90 || lat > 90) {
    return 'Latitude must be between -90 and 90.';
  }
  if (lng < -180 || lng > 180) {
    return 'Longitude must be between -180 and 180.';
  }
  const radius = toNullableNumber(v.attendance_radius_m);
  if (radius === null || radius < RADIUS_MIN || radius > RADIUS_MAX) {
    return `Attendance radius must be between ${RADIUS_MIN} and ${RADIUS_MAX} meters.`;
  }
  const accuracy = toNullableNumber(v.gps_max_accuracy_m);
  if (accuracy === null || accuracy < ACCURACY_MIN || accuracy > ACCURACY_MAX) {
    return `GPS max accuracy must be between ${ACCURACY_MIN} and ${ACCURACY_MAX} meters.`;
  }
  if (v.geo_address && String(v.geo_address).length > 500) {
    return 'Location address must be at most 500 characters.';
  }
  return null;
};

/**
 * Normalizes the picker value into the API payload shape (numbers parsed, time trimmed).
 * When app attendance is disabled, falls back any cleared/invalid geofence values to safe
 * server defaults so saving basic campus edits is never blocked.
 */
export const toBranchLocationPayload = (value) => {
  const v = value || {};
  const enabled = Number(v.geo_attendance_enabled) === 1 ? 1 : 0;

  let lat = toNullableNumber(v.latitude);
  let lng = toNullableNumber(v.longitude);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    lat = null;
    lng = null;
  }

  const rawRadius = toNullableNumber(v.attendance_radius_m);
  const safeRadius =
    rawRadius !== null && rawRadius >= RADIUS_MIN && rawRadius <= RADIUS_MAX
      ? Math.round(rawRadius)
      : DEFAULT_BRANCH_LOCATION.attendance_radius_m;

  const rawAccuracy = toNullableNumber(v.gps_max_accuracy_m);
  const safeAccuracy =
    rawAccuracy !== null && rawAccuracy >= ACCURACY_MIN && rawAccuracy <= ACCURACY_MAX
      ? Math.round(rawAccuracy)
      : DEFAULT_BRANCH_LOCATION.gps_max_accuracy_m;

  const rawLateAfter = String(v.late_after || '').trim().slice(0, 5);
  const safeLateAfter = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawLateAfter) ? rawLateAfter : null;

  const rawStaffLateAfter = String(v.staff_late_after || '').trim().slice(0, 5);
  const safeStaffLateAfter = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawStaffLateAfter) ? rawStaffLateAfter : null;

  const parsedDays = parseWorkingDays(v.working_days);
  const safeWorkingDays =
    parsedDays.length > 0 ? parsedDays.join(',') : DEFAULT_BRANCH_LOCATION.working_days;

  return {
    latitude: lat,
    longitude: lng,
    geo_address: v.geo_address ? String(v.geo_address).trim().slice(0, 500) : null,
    attendance_radius_m: safeRadius,
    gps_max_accuracy_m: safeAccuracy,
    late_after: safeLateAfter,
    staff_late_after: safeStaffLateAfter,
    working_days: safeWorkingDays,
    geo_attendance_enabled: enabled,
  };
};
