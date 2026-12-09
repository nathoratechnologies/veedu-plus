const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-11" -> "11 Dec" */
export function shortDate(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
}

export function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN')}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Greeting for the hour in Kerala. */
export function greeting(now: Date): { en: string; ml: string } {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(now)) % 24;
  if (h < 12) return { en: 'Good morning', ml: 'സുപ്രഭാതം' };
  if (h < 17) return { en: 'Good afternoon', ml: 'നമസ്കാരം' };
  return { en: 'Good evening', ml: 'ശുഭസന്ധ്യ' };
}
