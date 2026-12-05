// Date helpers — single source of truth for timestamp handling.
// All formatters use 'en-GB' locale for consistent output.

const LOCALE = 'en-GB';

export function parseDate(value: string | number | null | undefined | unknown[]): Date | null {
  if (value === null || value === undefined || value === '') return null;
  // Java LocalDateTime / LocalDate array: [year, month(1-indexed), day, hour?, minute?, second?, nano?]
  if (Array.isArray(value)) {
    const [y, mo, d, h = 0, m = 0, s = 0, ns = 0] = value as number[];
    if (!y || !mo || !d) return null;
    const date = new Date(y, mo - 1, d, h, m, s, Math.floor(ns / 1_000_000));
    return isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'number') {
    if (!isFinite(value)) return null;
    // < 1e12 → epoch seconds, else epoch ms
    const date = new Date(value < 1e12 ? value * 1000 : value);
    return isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value as string);
  return isNaN(date.getTime()) ? null : date;
}

export function fromNow(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  const diff = Date.now() - d.getTime();
  if (diff < 0) {
    const future = Math.abs(diff);
    const mins = Math.floor(future / 60_000);
    if (mins < 1) return 'in a moment';
    if (mins < 60) return `in ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `in ${hrs}h`;
    return `in ${Math.floor(hrs / 24)}d`;
  }
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function formatAbsolute(
  value: string | number | null | undefined,
  opts?: Intl.DateTimeFormatOptions
): string {
  const d = parseDate(value);
  if (!d) return '—';
  return d.toLocaleString(
    LOCALE,
    opts ?? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }
  );
}

export function formatDuration(
  start: string | number | null | undefined,
  end: string | number | null | undefined
): string {
  const s = parseDate(start);
  const e = end ? parseDate(end) : new Date();
  if (!s || !e) return '—';
  const diff = e.getTime() - s.getTime();
  if (diff < 0) return '—';
  const totalMins = Math.floor(diff / 60_000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function formatAxisTime(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '';
  return d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatDate(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  return d.toLocaleDateString(LOCALE);
}
