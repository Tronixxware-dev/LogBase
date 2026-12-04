// Small helpers for the Tax & cash page, the Business report and the insurance pages.

import { dayInput } from '@/lib/expenses';

function pad(n) {
  return String(n).padStart(2, '0');
}

function key(y, m, d) {
  return `${y}-${pad(m + 1)}-${pad(d)}`;
}

// Periods the Tax & cash page offers. Each gives { from, to } as "YYYY-MM-DD".
export const TAX_PERIODS = [
  { key: 'month', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'quarter', label: 'Last 3 months' },
  { key: 'year', label: 'This year' },
  { key: 'custom', label: 'Choose dates' },
];

export function taxPeriodRange(periodKey, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = dayInput(now);
  if (periodKey === 'lastMonth') {
    const last = new Date(y, m, 0);
    return { from: key(last.getFullYear(), last.getMonth(), 1), to: key(last.getFullYear(), last.getMonth(), last.getDate()) };
  }
  if (periodKey === 'quarter') {
    const start = new Date(y, m - 2, 1);
    return { from: key(start.getFullYear(), start.getMonth(), 1), to: today };
  }
  if (periodKey === 'year') return { from: key(y, 0, 1), to: today };
  return { from: key(y, m, 1), to: today };
}

export function rangeQuery({ from, to }) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const text = params.toString();
  return text ? `?${text}` : '';
}

// "2026-10" -> "Oct 2026"
export function monthLabel(value) {
  const [y, m] = String(value).split('-').map(Number);
  if (!y || !m) return value;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-NG', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// "2026-10-05" -> "5 Oct 2026" (a day key, shown the same everywhere)
export function dayLabel(value) {
  if (!value) return '—';
  const text = String(value).slice(0, 10);
  const [y, m, d] = text.split('-').map(Number);
  if (!y || !m || !d) return text;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function percentText(value) {
  return value === null || value === undefined ? '—' : `${value}%`;
}

// Policy types offered as suggestions (the field accepts anything)
export const POLICY_TYPES = ['Motor', 'Fire and property', 'Life', 'Health', 'Marine', 'Travel', 'Business', 'Liability', 'Personal accident'];

// How a policy's state is shown
export const POLICY_STATE = {
  active: { label: 'Running', tone: 'green' },
  due: { label: 'Due for renewal', tone: 'amber' },
  expired: { label: 'Expired', tone: 'red' },
  renewed: { label: 'Renewed', tone: 'gray' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
};

export const CLAIM_TONES = { reported: 'amber', submitted: 'blue', in_review: 'blue', approved: 'teal', paid: 'green', rejected: 'red', closed: 'gray' };

export function daysLeftText(days) {
  if (days === 0) return 'ends today';
  if (days > 0) return `${days} day${days === 1 ? '' : 's'} left`;
  const ago = -days;
  return `ended ${ago} day${ago === 1 ? '' : 's'} ago`;
}
