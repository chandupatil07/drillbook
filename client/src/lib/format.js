const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function ago(date) {
  const minutes = Math.round((new Date(date) - Date.now()) / 60_000);
  if (minutes > -60) return relative.format(minutes, 'minute');
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour');
  return relative.format(Math.round(minutes / 1440), 'day');
}

export const clock = (date) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const dayTime = (date) => new Date(date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function duration(start, end) {
  const seconds = Math.max(0, Math.floor((new Date(end) - new Date(start)) / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ''}${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const STATUS = {
  ready: { label: 'Ready', icon: '✓' },
  fading: { label: 'Fading', icon: '◐' },
  risk: { label: 'At risk', icon: '!' },
  untested: { label: 'Untested', icon: '?' },
};

export const OUTCOME = {
  worked: 'Worked',
  workaround: 'Needed a workaround',
  failed: 'Failed',
  skipped: 'Skipped',
  pending: 'Not reached',
};

export function drillAdvice({ status, daysUntilStale }) {
  if (status === 'untested') return 'Never drilled in its current form';
  if (daysUntilStale === 0) return 'Drill it now';
  return `Drill within ${plural(daysUntilStale, 'day')}`;
}
