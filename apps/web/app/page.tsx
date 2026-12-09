import Link from 'next/link';
import { Logo } from '../components/Logo';

const FEATURES = [
  { t: 'Daily check-in', ml: 'ഞാൻ സുഖമാണ്', d: 'Amma taps one big button each morning. If she doesn\'t by the time you set, you get an alert.' },
  { t: 'Medicine reminders', ml: 'മരുന്ന് സമയം', d: 'Spoken reminders in Malayalam, and a note to you when a strip is running low.' },
  { t: 'SOS', ml: 'സഹായം', d: 'One press calls the first contact and tells the rest of the family, with location.' },
  { t: 'House bills', ml: 'വീട്ടു ബില്ലുകൾ', d: 'KSEB, water, land and building tax, insurance and LPG in one calendar for every sibling.' },
  { t: 'Document vault', ml: 'രേഖകൾ', d: 'Title deed, Aadhaar copies and policies, shared only with the people you choose.' },
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="lhead">
        <Link href="/" className="brand"><Logo /> <span>Veedu+</span></Link>
        <Link href="/dashboard" className="btn small">See the dashboard</Link>
      </header>
      <main id="main">
        <section className="hero">
          <p lang="ml" className="ml kicker">അമ്മയും അച്ഛനും, നാട്ടിലെ വീടും</p>
          <h1>Your parents and your house in Kerala, looked after from abroad.</h1>
          <p className="lead">
            Parents get a Malayalam app with large buttons. You get one dashboard for their check-ins,
            medicines, the house bills and the family documents, shared with your brothers and sisters.
          </p>
          <Link className="btn" href="/dashboard">Open the sample dashboard</Link>
        </section>
        <section className="features" aria-label="What Veedu+ does">
          {FEATURES.map((f) => (
            <article key={f.t}>
              <h2>{f.t}</h2>
              <p lang="ml" className="ml">{f.ml}</p>
              <p>{f.d}</p>
            </article>
          ))}
        </section>
      </main>
      <footer className="lfoot">
        <p>Veedu+ is being built by Nathora Technologies, Kochi. Closed beta for families in Ernakulam district.</p>
      </footer>
    </div>
  );
}
