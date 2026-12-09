// Sample data for the public preview, until sign-up is built (sprint 2).
// Dates are built from "now" so the preview never goes stale.
import type { Bill } from '@veedu/shared';

export const demoHouse = { name: 'Kunnath House', place: 'Aluva', timezone: 'Asia/Kolkata' };

const DAY = 86_400_000;

/** YYYY-MM-DD in IST, `offset` days from today. */
function istDate(now: Date, offset: number): string {
  return new Date(now.getTime() + offset * DAY + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Today's IST date at HH:MM, as an instant. */
function istToday(now: Date, hhmm: string): Date {
  return new Date(`${istDate(now, 0)}T${hhmm}:00+05:30`);
}

export interface DemoParent {
  id: string;
  display_name: string;
  full_name: string;
  age: number;
  checkin_due_local: string;
  last_checkin: Date | null;
  meds: string;
}

export function demoParents(now: Date): DemoParent[] {
  // Amma checked in this morning (or an hour ago, if it's early).
  const morning = istToday(now, '08:12');
  const ammaLast = morning < now ? morning : new Date(now.getTime() - 3_600_000);
  return [
    { id: 'p1', display_name: 'Amma', full_name: 'Sarala', age: 72, checkin_due_local: '10:00',
      last_checkin: ammaLast, meds: '2 of 3 taken' },
    // Achan's deadline is set to the end of the day so the preview shows "Pending", not an alarm.
    { id: 'p2', display_name: 'Achan', full_name: 'Gopalan', age: 78, checkin_due_local: '23:59',
      last_checkin: null, meds: '1 of 2 taken' },
  ];
}

export function demoBills(now: Date): Bill[] {
  const b = (id: string, title: string, provider: string, amount: number, offset: number, repeat: Bill['repeat']): Bill => ({
    id, house_id: 'h', title, provider, account_ref: null, amount_inr: amount,
    due_date: istDate(now, offset), repeat, usual_payer: null, paid_at: null,
  });
  return [
    b('b1', 'Land tax', 'Village office', 1800, -8, 'yearly'),
    b('b2', 'KSEB electricity', 'KSEB', 1240, 3, 'bimonthly'),
    b('b3', 'Water Authority', 'KWA', 310, 6, 'bimonthly'),
    b('b4', 'Building tax', 'Panchayat', 2150, 23, 'yearly'),
  ];
}
