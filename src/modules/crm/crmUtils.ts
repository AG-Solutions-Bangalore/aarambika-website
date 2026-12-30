import { ApiError } from '../../lib/api';

const moneyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function formatMoney(value: unknown): string {
  const amount = Number(value);
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

export function formatCompactMoney(value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '₹0';
  const abs = Math.abs(amount);
  const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, '');
  if (abs >= 1_00_00_000) return '₹' + trim(amount / 1_00_00_000) + ' Cr';
  if (abs >= 1_00_000) return '₹' + trim(amount / 1_00_000) + ' L';
  if (abs >= 1_000) return '₹' + trim(amount / 1_000) + ' K';
  return formatMoney(amount);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return value;
  return dateFormatter.format(date);
}

export function formatDateRange(from?: string | null, to?: string | null): string {
  const start = from || '';
  const end = to || '';
  if (start && end && start !== end) return formatDate(start) + ' – ' + formatDate(end);
  if (start) return formatDate(start);
  if (end) return formatDate(end);
  return '—';
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

export function timeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value);
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const twelve = hours % 12 || 12;
  return twelve + ':' + minutes + ' ' + suffix;
}

export function timeInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return match[1].padStart(2, '0') + ':' + match[2];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Today's date in India Standard Time, as YYYY-MM-DD. */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function monthStartISO(): string {
  return todayISO().slice(0, 8) + '01';
}

export function addMonthsISO(dateISO: string, months: number): string {
  const [year, month, day] = dateISO.split('-').map(Number);
  if (!year || !month || !day) return dateISO;
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

export type BookingStatusKey = 'Pending' | 'Confirmed' | 'Cancel' | 'Finish';

export function canonicalBookingStatus(status: string): BookingStatusKey {
  const value = String(status || '').trim().toLowerCase();
  if (value === 'confirmed') return 'Confirmed';
  if (value === 'cancel' || value === 'cancelled' || value === 'canceled') return 'Cancel';
  if (value === 'finish' || value === 'finished') return 'Finish';
  return 'Pending';
}

export function bookingStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  const value = status.toLowerCase();
  if (value === 'confirmed') return 'success';
  if (value === 'pending') return 'warning';
  if (value === 'cancel' || value === 'cancelled' || value === 'canceled') return 'danger';
  if (value === 'finish' || value === 'finished') return 'info';
  return 'neutral';
}

export function activeStatusTone(status: string): 'success' | 'neutral' {
  return status.toLowerCase() === 'active' ? 'success' : 'neutral';
}

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

export function downloadCsv(filename: string, rows: unknown[][]): void {
  const csv = '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
