/**
 * Formats an attendance datetime (ISO string or "YYYY-MM-DD HH:mm:ss") as "hh:mm AM/PM".
 * Returns an empty string when the value is missing or invalid.
 */
export const formatAttendanceTime = (value) => {
  if (!value) return '';
  const raw = String(value);
  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
};

/** Backwards-compatible alias for check-in time formatting */
export const formatCheckInTime = formatAttendanceTime;

/**
 * Format working duration as e.g. "7h 34m" or "45m".
 * Prefers server-computed workingMinutes; falls back to computing from checkIn/checkOut.
 */
export const formatWorkingDuration = (checkIn, checkOut, workingMinutes = null) => {
  let mins =
    workingMinutes !== null && workingMinutes !== undefined && Number.isFinite(Number(workingMinutes))
      ? Math.floor(Number(workingMinutes))
      : null;

  if (mins === null && checkIn && checkOut) {
    const start = new Date(String(checkIn).includes('T') ? String(checkIn) : String(checkIn).replace(' ', 'T'));
    const end = new Date(String(checkOut).includes('T') ? String(checkOut) : String(checkOut).replace(' ', 'T'));
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end.getTime() >= start.getTime()) {
      mins = Math.floor((end.getTime() - start.getTime()) / 60000);
    }
  }

  if (mins === null || mins < 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

/** Returns current local time formatted as "HH:mm" for HTML time inputs. */
export const getCurrentHHmm = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};
