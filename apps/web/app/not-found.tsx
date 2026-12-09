import Link from 'next/link';
import { Logo } from '../components/Logo';

export default function NotFound() {
  return (
    <main className="center" id="main">
      <div className="card login" style={{ textAlign: 'center' }}>
        <Logo size={48} />
        <h1>Page not found</h1>
        <Link className="btn" href="/">Go to the admin panel</Link>
      </div>
    </main>
  );
}
