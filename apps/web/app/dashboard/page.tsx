export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { billStatus, checkinStatus, daysUntil } from '@veedu/shared';
import { demoBills, demoHouse, demoParents } from '../../lib/demo';

const NAV = ['Overview', 'Parents', 'House calendar', 'Documents', 'Family group', 'Settings'];

export default function Dashboard() {
  const now = new Date();
  const tz = demoHouse.timezone;
  const overdue = demoBills.filter((b) => billStatus(now, b.due_date, b.paid_at, tz) === 'overdue');
  const dueThisMonth = demoBills
    .filter((b) => !b.paid_at && b.due_date.slice(0, 7) <= now.toISOString().slice(0, 7))
    .reduce((s, b) => s + (b.amount_inr ?? 0), 0);

  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <h2 style={{ margin: '0 0 24px 12px' }}>Veedu+</h2>
        {NAV.map((n, i) => (
          <Link key={n} href="#" className={i === 0 ? 'on' : ''}>{n}</Link>
        ))}
      </nav>
      <main className="main">
        <p style={{ color: 'var(--muted)', margin: 0 }}>{demoHouse.name}, {demoHouse.place}</p>
        <h1 style={{ marginTop: 4 }}>Good evening</h1>

        <section className="grid4" aria-label="Parents" style={{ marginBottom: 24 }}>
          {demoParents.map((p) => {
            const st = checkinStatus(now, p.checkin_due_local, tz, p.last_checkin ? new Date(p.last_checkin) : null);
            return (
              <div key={p.id} className={st === 'ok' ? 'parent' : 'parent pending'}>
                <strong style={{ fontSize: 20 }}>{p.display_name} · {p.full_name}, {p.age}</strong>
                <p style={{ margin: '6px 0' }}>
                  {st === 'ok' ? 'Checked in today' : st === 'pending' ? `Not checked in yet · due by ${p.checkin_due_local}` : 'Missed today\'s check-in'}
                </p>
                <span className="badge">{st === 'ok' ? 'All good' : st === 'pending' ? 'Pending' : 'Missed'}</span>
                <p style={{ margin: '10px 0 0' }}>Medicines: {p.meds}</p>
              </div>
            );
          })}
        </section>

        <section className="grid4" style={{ marginBottom: 24 }}>
          <div className="card"><div>Due this month</div><strong style={{ fontSize: 28 }}>₹{dueThisMonth.toLocaleString('en-IN')}</strong></div>
          <div className="card"><div>Overdue</div><strong style={{ fontSize: 28, color: 'var(--red)' }}>{overdue.length} bill</strong></div>
        </section>

        <section className="card">
          <h2 style={{ marginTop: 0 }}>Bills and renewals</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th align="left">Item</th><th align="left">Amount</th><th align="left">Due</th><th align="left">Status</th></tr></thead>
            <tbody>
              {demoBills.map((b) => {
                const d = daysUntil(now, b.due_date, tz);
                return (
                  <tr key={b.id} style={{ borderTop: '1px solid #eee' }}>
                    <td style={{ padding: '10px 0' }}><strong>{b.title}</strong><br /><small>{b.provider}</small></td>
                    <td>₹{b.amount_inr?.toLocaleString('en-IN')}</td>
                    <td>{b.due_date}</td>
                    <td>{d < 0 ? 'Overdue' : `${d} days`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
