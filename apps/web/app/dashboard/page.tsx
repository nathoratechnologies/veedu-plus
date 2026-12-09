'use client';

import { useEffect, useState } from 'react';
import { billStatus, checkinStatus, daysUntil, localParts, type CheckinStatus } from '@veedu/shared';
import { Shell } from '../../components/Shell';
import { demoBills, demoHouse, demoParents } from '../../lib/demo';
import { greeting, plural, rupees, shortDate } from '../../lib/format';

const ORDER: Record<CheckinStatus, number> = { missed: 0, pending: 1, ok: 2 };
const LABEL: Record<CheckinStatus, string> = { ok: 'All good', pending: 'Pending', missed: 'Missed' };

export default function Dashboard() {
  // Render with the real clock in the browser so the preview is always current.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  if (!now) return <Shell><p className="muted">Loading…</p></Shell>;

  const tz = demoHouse.timezone;
  const parents = demoParents(now)
    .map((p) => ({ ...p, st: checkinStatus(now, p.checkin_due_local, tz, p.last_checkin) }))
    .sort((a, b) => ORDER[a.st] - ORDER[b.st]);
  const bills = demoBills(now).map((b) => ({ ...b, st: billStatus(now, b.due_date, b.paid_at, tz), d: daysUntil(now, b.due_date, tz) }));
  const overdue = bills.filter((b) => b.st === 'overdue');
  const month = localParts(now, tz).date.slice(0, 7);
  const dueThisMonth = bills
    .filter((b) => b.st !== 'overdue' && b.st !== 'paid' && b.due_date.slice(0, 7) === month)
    .reduce((s, b) => s + (b.amount_inr ?? 0), 0);
  const hi = greeting(now);
  const time = (d: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d);

  return (
    <Shell>
      <p className="muted" style={{ margin: 0 }}>{demoHouse.name}, {demoHouse.place}</p>
      <h1 className="greet">{hi.en} <span lang="ml" className="ml">{hi.ml}</span></h1>
      <p className="note">Preview with sample data. Your own family&apos;s data appears after sign-up, which is coming next.</p>

      <section className="parents" aria-label="Parents">
        {parents.map((p) => (
          <article key={p.id} className={`parent ${p.st}`}>
            <div className="row">
              <h2>{p.display_name} · {p.full_name}, {p.age}</h2>
              <span className={`badge ${p.st}`}>{LABEL[p.st]}</span>
            </div>
            <p>
              {p.st === 'ok' && p.last_checkin && <>Checked in at {time(p.last_checkin)}</>}
              {p.st === 'pending' && <>Not checked in yet · due by {p.checkin_due_local === '23:59' ? 'tonight' : p.checkin_due_local}</>}
              {p.st === 'missed' && <>Missed today&apos;s check-in. Call {p.display_name} or ask a neighbour to check.</>}
            </p>
            <p className="meds">Medicines today: {p.meds}</p>
          </article>
        ))}
      </section>

      <section className="stats" aria-label="Summary">
        <div className="card"><span>Due this month</span><strong>{rupees(dueThisMonth)}</strong></div>
        <div className="card"><span>Overdue</span><strong className={overdue.length ? 'red' : ''}>{plural(overdue.length, 'bill')}</strong></div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Bills and renewals</h2>
        <div className="scroll">
          <table className="bills">
            <thead>
              <tr><th scope="col">Item</th><th scope="col" className="num">Amount</th><th scope="col">Due</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.title}</strong><br /><small className="muted">{b.provider}</small></td>
                  <td className="num nowrap">{rupees(b.amount_inr ?? 0)}</td>
                  <td className="nowrap">{shortDate(b.due_date)}</td>
                  <td>
                    <span className={`pill ${b.st}`}>
                      {b.st === 'overdue' ? `Overdue ${-b.d}d` : b.d === 0 ? 'Today' : `${b.d} days`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Shell>
  );
}
