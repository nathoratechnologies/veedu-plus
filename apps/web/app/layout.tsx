import './globals.css';
import type { ReactNode } from 'react';
import { Anek_Malayalam, Plus_Jakarta_Sans } from 'next/font/google';

const sans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const ml = Anek_Malayalam({ subsets: ['malayalam'], variable: '--font-ml', display: 'swap' });

const title = 'Veedu+ admin';
const description = 'Veedu+ admin panel.';

export const metadata = {
  metadataBase: new URL('https://veedu-plus.vercel.app'),
  title,
  description,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${ml.variable}`}>
      <body>{children}</body>
    </html>
  );
}
