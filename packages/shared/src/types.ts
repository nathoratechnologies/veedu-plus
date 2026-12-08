// Mirrors supabase/migrations/0001_schema.sql. Regenerate with
// `supabase gen types typescript` once the project exists.

export type MemberRole = 'owner' | 'admin' | 'member' | 'parent';
export type Lang = 'ml' | 'en';
export type CheckinStatus = 'ok' | 'missed' | 'pending';
export type DoseStatus = 'scheduled' | 'taken' | 'snoozed' | 'missed';
export type SosStatus = 'countdown' | 'active' | 'cancelled' | 'resolved';
export type BillStatus = 'upcoming' | 'due' | 'overdue' | 'paid';
export type Repeat = 'none' | 'monthly' | 'bimonthly' | 'quarterly' | 'yearly';

export interface House {
  id: string;
  name: string;            // "Kunnath House"
  place: string | null;    // "Aluva"
  timezone: string;        // "Asia/Kolkata"
  created_by: string;
  created_at: string;
}

export interface Parent {
  id: string;
  house_id: string;
  user_id: string | null;  // set when the parent's phone is paired
  display_name: string;    // "Amma"
  full_name: string;       // "Sarala Gopalan"
  birth_year: number | null;
  language: Lang;
  checkin_due_local: string; // "10:00"
  health_notes: string | null;
}

export interface Medicine {
  id: string;
  parent_id: string;
  name: string;
  dose: string | null;
  times_local: string[];   // ["08:00","20:00"]
  stock_count: number | null;
  refill_alert_at: number; // alert family when stock <= this
  active: boolean;
}

export interface Bill {
  id: string;
  house_id: string;
  title: string;           // "KSEB electricity"
  provider: string | null;
  account_ref: string | null;
  amount_inr: number | null;
  due_date: string;        // YYYY-MM-DD
  repeat: Repeat;
  usual_payer: string | null;
  paid_at: string | null;
}

export interface DocumentRow {
  id: string;
  house_id: string;
  title: string;
  category: string;
  storage_path: string;
  expires_on: string | null;
  uploaded_by: string;
}
