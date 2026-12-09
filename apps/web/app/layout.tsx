import './globals.css';
import type { ReactNode } from 'react';
import { Anek_Malayalam, Plus_Jakarta_Sans } from 'next/font/google';

const sans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const ml = Anek_Malayalam({ subsets: ['malayalam'], variable: '--font-ml', display: 'swap' });

const title = 'Veedu+ · Your parents and your house in Kerala';
const description = 'Daily check-ins, Malayalam medicine reminders, SOS, house bills and a family document vault for Kerala families living abroad.';

export const metadata = {
  metadataBase: new URL('https://veedu-plus.vercel.app'),
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'en_IN', siteName: 'Veedu+' },
  twitter: { card: 'summary', title, description },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${ml.variable}`}>
      <body>{children}</body>
    </html>
  );
}
