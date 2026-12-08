import { describe, expect, it } from 'vitest';
import { billStatus, checkinStatus, daysUntil, toMinutes } from './checkin';

const IST = 'Asia/Kolkata';

describe('toMinutes', () => {
  it('parses HH:MM', () => expect(toMinutes('10:30')).toBe(630));
  it('rejects bad input', () => expect(() => toMinutes('25:00')).toThrow());
});

describe('checkinStatus', () => {
  // 2026-12-08 04:00Z = 09:30 IST
  const before = new Date('2026-12-08T04:00:00Z');
  // 2026-12-08 05:00Z = 10:30 IST
  const after = new Date('2026-12-08T05:00:00Z');

  it('pending before the deadline', () => expect(checkinStatus(before, '10:00', IST, null)).toBe('pending'));
  it('missed after the deadline', () => expect(checkinStatus(after, '10:00', IST, null)).toBe('missed'));
  it('ok when checked in today (IST)', () =>
    expect(checkinStatus(after, '10:00', IST, new Date('2026-12-08T02:42:00Z'))).toBe('ok'));
  it('yesterday IST does not count', () =>
    expect(checkinStatus(after, '10:00', IST, new Date('2026-12-07T18:00:00Z'))).toBe('missed'));
});

describe('bills', () => {
  const now = new Date('2026-12-08T10:00:00Z');
  it('days until', () => expect(daysUntil(now, '2026-12-11', IST)).toBe(3));
  it('overdue', () => expect(billStatus(now, '2026-11-30', null, IST)).toBe('overdue'));
  it('due within a week', () => expect(billStatus(now, '2026-12-14', null, IST)).toBe('due'));
  it('upcoming', () => expect(billStatus(now, '2026-12-31', null, IST)).toBe('upcoming'));
  it('paid wins', () => expect(billStatus(now, '2026-11-30', '2026-11-29', IST)).toBe('paid'));
});
