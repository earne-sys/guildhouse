import i18n from '@/i18n';

const locale = () => (i18n.language === 'en' ? 'en-GB' : i18n.language);

export const formatNumber = (n: number) => new Intl.NumberFormat(locale()).format(Math.round(n));

/** "45s", "25 min", "1 h 30 min", "8 h" */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 120) return i18n.t('time.s', { n: s });
  if (s < 3600) return i18n.t('time.m', { n: Math.round(s / 60) });
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return m ? i18n.t('time.hm', { h, m }) : i18n.t('time.h', { n: h });
}

/** "2:14:05" or "4:05" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export const formatPercent = (x: number) => `${Math.round(x * 100)}%`;
