import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Veedu+ · Your parents and your house in Kerala',
  description: 'Daily check-ins, medicine reminders, SOS, house bills and a family document vault.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
