import Link from 'next/link';
import { Logo } from '../components/Logo';

export default function NotFound() {
  return (
    <main className="notfound" id="main">
      <Logo size={48} />
      <h1>This page isn&apos;t here</h1>
      <p lang="ml" className="ml">ഈ പേജ് കണ്ടെത്താനായില്ല</p>
      <Link className="btn" href="/">Back to Veedu+</Link>
    </main>
  );
}
