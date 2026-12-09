import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './Logo';

const SOON = ['Parents', 'House calendar', 'Documents', 'Family group', 'Settings'];

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <Link href="/" className="brand"><Logo /> <span>Veedu+</span></Link>
        <ul className="nav">
          <li><Link href="/dashboard" className="on" aria-current="page">Overview</Link></li>
          {SOON.map((n) => (
            <li key={n}><span className="soon" aria-disabled="true">{n} <small>Soon</small></span></li>
          ))}
        </ul>
        <p className="plan">Family plan · ₹299/mo<br /><small>Free during the beta</small></p>
      </nav>
      <header className="topbar">
        <Link href="/" className="brand"><Logo size={28} /> <span>Veedu+</span></Link>
        <Link href="/dashboard" className="on" aria-current="page">Overview</Link>
      </header>
      <main className="main" id="main">{children}</main>
    </div>
  );
}
