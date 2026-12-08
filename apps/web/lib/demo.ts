// Demo data until the Supabase project is connected (sprint 2, task T6).
import type { Bill } from '@veedu/shared';

export const demoHouse = { name: 'Kunnath House', place: 'Aluva', timezone: 'Asia/Kolkata' };

export const demoParents = [
  { id: 'p1', display_name: 'Amma', full_name: 'Sarala', age: 72, checkin_due_local: '10:00',
    last_checkin: '2026-12-08T02:42:00Z', meds: '2 of 3 taken' },
  { id: 'p2', display_name: 'Achan', full_name: 'Gopalan', age: 78, checkin_due_local: '10:00',
    last_checkin: '2026-12-07T03:10:00Z', meds: '1 of 2 taken' },
];

export const demoBills: Bill[] = [
  { id: 'b1', house_id: 'h', title: 'Land tax', provider: 'Village office', account_ref: null, amount_inr: 1800, due_date: '2026-11-30', repeat: 'yearly', usual_payer: null, paid_at: null },
  { id: 'b2', house_id: 'h', title: 'KSEB electricity', provider: 'KSEB', account_ref: '1155 6789 0123', amount_inr: 1240, due_date: '2026-12-11', repeat: 'bimonthly', usual_payer: null, paid_at: null },
  { id: 'b3', house_id: 'h', title: 'Water Authority', provider: 'KWA', account_ref: null, amount_inr: 310, due_date: '2026-12-14', repeat: 'bimonthly', usual_payer: null, paid_at: null },
  { id: 'b4', house_id: 'h', title: 'Building tax', provider: 'Panchayat', account_ref: null, amount_inr: 2150, due_date: '2026-12-31', repeat: 'yearly', usual_payer: null, paid_at: null },
];
