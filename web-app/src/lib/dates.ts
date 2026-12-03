// Date helpers — single source of truth for timestamp handling.
// Backend serialises Instant as ISO-8601 strings; some fields (Reading.id.ts)
// come back as epoch seconds. This file normalises both.

export function parseDate(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (!isFinite(value)) return null;
    // < 1e12 → epoch seconds, else epoch ms
    const d = new Date(value < 1e12 ? value * 1000 : value);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

export function fromNow(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  const diff = Date.now() - d.getTime();
  if (diff < 0) {
    // future
    const future = Math.abs(diff);
    const mins = Math.floor(future / 60000);
    if (mins < 1) return 'in a moment';
    if (mins < 60) return `in ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `in ${hrs}h`;
    return `in ${Math.floor(hrs / 24)}d`;
  }
  const mins = Math.floor(diff / 60000);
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
    [],
    opts ?? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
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
  const totalMins = Math.floor(diff / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function formatAxisTime(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(value: string | number | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  return d.toLocaleDateString();
}
