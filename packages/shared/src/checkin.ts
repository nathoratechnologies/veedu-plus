import type { BillStatus, CheckinStatus } from './types';

/** Minutes since midnight for "HH:MM". */
export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) throw new Error(`Bad time: ${hhmm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Bad time: ${hhmm}`);
  return h * 60 + min;
}

/** Local "HH:MM" and "YYYY-MM-DD" for an instant in a time zone. */
export function localParts(at: Date, timeZone: string): { date: string; time: string } {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const hour = p.hour === '24' ? '00' : p.hour;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${hour}:${p.minute}` };
}

/**
 * Today's check-in state for a parent.
 * lastCheckin: the most recent check-in instant, or null.
 */
export function checkinStatus(
  now: Date,
  dueLocal: string,
  timeZone: string,
  lastCheckin: Date | null,
): CheckinStatus {
  const today = localParts(now, timeZone).date;
  if (lastCheckin && localParts(lastCheckin, timeZone).date === today) return 'ok';
  return toMinutes(localParts(now, timeZone).time) >= toMinutes(dueLocal) ? 'missed' : 'pending';
}

/** Days from today (local) to a YYYY-MM-DD due date; negative = overdue. */
export function daysUntil(now: Date, due: string, timeZone: string): number {
  const today = localParts(now, timeZone).date;
  const a = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  const b = Date.UTC(+due.slice(0, 4), +due.slice(5, 7) - 1, +due.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function billStatus(now: Date, due: string, paidAt: string | null, timeZone: string): BillStatus {
  if (paidAt) return 'paid';
  const d = daysUntil(now, due, timeZone);
  if (d < 0) return 'overdue';
  if (d <= 7) return 'due';
  return 'upcoming';
}
