import Link from 'next/link';

export default function Landing() {
  return (
    <main className="main" style={{ margin: '0 auto', paddingTop: 80 }}>
      <h1 style={{ fontSize: 44, margin: 0 }}>Your parents and your house in Kerala, looked after from anywhere.</h1>
      <p style={{ color: 'var(--muted)', fontSize: 18, maxWidth: 640 }}>
        Veedu+ gives Amma and Achan a simple Malayalam app with one big &quot;I&apos;m OK&quot; button, medicine
        reminders and SOS. You get a dashboard for their health, the house bills and the family documents.
      </p>
      <Link className="btn" href="/dashboard">Open family dashboard</Link>
    </main>
  );
}
