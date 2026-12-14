import { Icon } from '@/components/Icons';

// Flat, colourful icons (48x48 grid) for the menus, the tab bar and the shortcut tiles.
// <ColorIcon name="products" className="h-6 w-6" />  — a name without a colour icon falls back to the outline icon.
const W = '#ffffff';

const box = (
  <>
    <path d="M6 18l18-9 18 9v18l-18 9-18-9z" fill="#f59e0b" />
    <path d="M24 27v18l-18-9V18z" fill="#d97706" />
    <path d="M24 27l18-9v18l-18 9z" fill="#b45309" />
    <path d="M6 18l18 9 18-9-18-9z" fill="#fde68a" />
  </>
);
const people = (a, b) => (
  <>
    <circle cx="18" cy="17" r="7" fill={a} />
    <path d="M4 40a14 14 0 0 1 28 0z" fill={a} />
    <circle cx="34" cy="19" r="6" fill={b} />
    <path d="M26 40a11 11 0 0 1 20 0z" fill={b} />
  </>
);
const shelves = (
  <>
    <rect x="6" y="6" width="36" height="36" rx="6" fill="#06b6d4" />
    <rect x="6" y="22" width="36" height="3.5" fill="#0e7490" />
    <rect x="11" y="11" width="8" height="11" rx="2" fill={W} />
    <rect x="21" y="14" width="7" height="8" rx="2" fill="#fde047" />
    <rect x="30" y="10" width="7" height="12" rx="2" fill="#fda4af" />
    <rect x="11" y="29" width="12" height="10" rx="2" fill={W} />
    <rect x="26" y="31" width="11" height="8" rx="2" fill="#a5f3fc" />
  </>
);
const sq = (c) => <rect x="6" y="6" width="36" height="36" rx="10" fill={c} />;
const cart = (c) => (
  <>
    {sq(c)}
    <path d="M12 15h4l3 14h14l3-10H18" fill="none" stroke={W} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="21" cy="35" r="2.6" fill={W} />
    <circle cx="31" cy="35" r="2.6" fill={W} />
  </>
);
const truck = (c, d) => (
  <>
    <rect x="4" y="12" width="25" height="22" rx="5" fill={c} />
    <path d="M29 20h8l7 8v6H29z" fill={d} />
    <circle cx="14" cy="36" r="5" fill="#1f2937" />
    <circle cx="35" cy="36" r="5" fill="#1f2937" />
    <circle cx="14" cy="36" r="2" fill={W} />
    <circle cx="35" cy="36" r="2" fill={W} />
  </>
);
const arrows = (c, a, b) => (
  <>
    {sq(c)}
    <path d="M13 19h18m0 0-5-5m5 5-5 5" fill="none" stroke={a} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M35 30H17m0 0 5-5m-5 5 5 5" fill="none" stroke={b} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

const shapes = {
  overview: (
    <>
      {sq('#3b82f6')}
      <rect x="13" y="23" width="6" height="11" rx="2" fill={W} />
      <rect x="22" y="17" width="6" height="17" rx="2" fill="#86efac" />
      <rect x="31" y="26" width="6" height="8" rx="2" fill="#fde047" />
    </>
  ),
  sales: (
    <>
      {sq('#22c55e')}
      <path d="M12 32l8-8 6 5 10-12" fill="none" stroke={W} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M29 17h7v7" fill="none" stroke={W} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  record: (
    <>
      <path d="M10 16h28l-2.5 22a4 4 0 0 1-4 3.5H16.5a4 4 0 0 1-4-3.5z" fill="#f97316" />
      <path d="M17 20v-4a7 7 0 0 1 14 0v4" fill="none" stroke="#9a3412" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="19" cy="24" r="2" fill={W} />
      <circle cx="29" cy="24" r="2" fill={W} />
      <path d="M20 31q4 4 8 0" stroke={W} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  products: box,
  inventory: shelves,
  stock: shelves,
  customers: people('#8b5cf6', '#c4b5fd'),
  team: people('#0d9488', '#5eead4'),
  user: (
    <>
      <circle cx="24" cy="16" r="9" fill="#8b5cf6" />
      <path d="M7 42a17 17 0 0 1 34 0z" fill="#c4b5fd" />
    </>
  ),
  expenses: (
    <>
      <rect x="6" y="14" width="36" height="26" rx="7" fill="#16a34a" />
      <rect x="10" y="8" width="26" height="14" rx="4" fill="#86efac" transform="rotate(-8 23 15)" />
      <rect x="28" y="23" width="14" height="10" rx="5" fill="#bbf7d0" />
      <circle cx="34" cy="28" r="2.5" fill="#16a34a" />
    </>
  ),
  note: (
    <>
      <rect x="9" y="5" width="30" height="38" rx="7" fill="#ec4899" />
      <circle cx="24" cy="22" r="9" fill="#fbcfe8" />
      <path d="M24 22V13a9 9 0 0 1 9 9z" fill={W} />
      <rect x="15" y="35" width="18" height="3" rx="1.5" fill={W} />
    </>
  ),
  list: (
    <>
      <rect x="9" y="5" width="30" height="38" rx="7" fill="#8b5cf6" />
      <g fill={W}>
        <circle cx="16" cy="17" r="2" />
        <rect x="21" y="15.5" width="13" height="3" rx="1.5" />
        <circle cx="16" cy="25" r="2" />
        <rect x="21" y="23.5" width="13" height="3" rx="1.5" />
        <circle cx="16" cy="33" r="2" />
        <rect x="21" y="31.5" width="13" height="3" rx="1.5" />
      </g>
    </>
  ),
  settings: (
    <>
      <path d="M24 4l4 4 6-1 2 6 6 3-2 6 3 5-5 4-1 6-6 1-4 4-4-4-6-1-1-6-5-4 3-5-2-6 6-3 2-6 6 1z" fill="#6366f1" />
      <circle cx="24" cy="24" r="8" fill={W} />
      <circle cx="24" cy="24" r="3.5" fill="#a5b4fc" />
    </>
  ),
  deliveries: truck('#3b82f6', '#60a5fa'),
  suppliers: truck('#16a34a', '#4ade80'),
  swap: arrows('#6366f1', W, '#fde047'),
  transfer: arrows('#0891b2', W, '#a5f3fc'),
  returns: (
    <>
      {sq('#ef4444')}
      <path d="M17 18h12a8 8 0 0 1 0 16H17" fill="none" stroke={W} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 12l-6 6 6 6" fill="none" stroke={W} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  buy: cart('#f97316'),
  purchases: cart('#0ea5e9'),
  credit: (
    <>
      <rect x="4" y="9" width="40" height="30" rx="7" fill="#4f46e5" />
      <rect x="4" y="16" width="40" height="7" fill="#1e1b4b" />
      <rect x="10" y="29" width="14" height="4" rx="2" fill="#a5b4fc" />
      <circle cx="35" cy="31" r="3.5" fill="#fbbf24" />
    </>
  ),
  billing: (
    <>
      <circle cx="24" cy="24" r="19" fill="#f59e0b" />
      <circle cx="24" cy="24" r="13" fill="#fde047" />
      <path d="M19 31V17l10 14V17" fill="none" stroke="#b45309" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  scissors: (
    <>
      {sq('#ec4899')}
      <circle cx="17" cy="33" r="4.5" fill="none" stroke={W} strokeWidth="3" />
      <circle cx="31" cy="33" r="4.5" fill="none" stroke={W} strokeWidth="3" />
      <path d="M19 29l13-17M29 29L16 12" stroke={W} strokeWidth="3.2" strokeLinecap="round" />
    </>
  ),
  ruler: (
    <>
      <rect x="3" y="16" width="42" height="16" rx="4" fill="#fbbf24" transform="rotate(-30 24 24)" />
      <g stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" transform="rotate(-30 24 24)">
        <path d="M11 16v6M17 16v9M23 16v6M29 16v9M35 16v6" />
      </g>
    </>
  ),
  wrench: null,
  shirt: (
    <>
      <path d="M17 6l-12 8 5 8 5-3v22h18V19l5 3 5-8-12-8c-1 3-3.500 5-7 5s-6-2-7-5z" fill="#f43f5e" />
      <path d="M17 6c1 3 3.500 5 7 5s6-2 7-5" fill="none" stroke="#fda4af" strokeWidth="2.5" />
    </>
  ),
  categories: (
    <>
      <rect x="6" y="6" width="16" height="16" rx="5" fill="#3b82f6" />
      <rect x="26" y="6" width="16" height="16" rx="5" fill="#22c55e" />
      <rect x="6" y="26" width="16" height="16" rx="5" fill="#f97316" />
      <rect x="26" y="26" width="16" height="16" rx="5" fill="#a855f7" />
    </>
  ),
  activity: (
    <>
      {sq('#ef4444')}
      <path d="M9 25h8l4-10 6 20 4-10h8" fill="none" stroke={W} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  lookup: (
    <>
      <circle cx="21" cy="21" r="13" fill="#bae6fd" stroke="#0ea5e9" strokeWidth="5" />
      <path d="M31 31l11 11" stroke="#0369a1" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  scan: (
    <>
      <path d="M8 16V10a2 2 0 0 1 2-2h6M32 8h6a2 2 0 0 1 2 2v6M40 32v6a2 2 0 0 1-2 2h-6M16 40h-6a2 2 0 0 1-2-2v-6" fill="none" stroke="#16a34a" strokeWidth="4.5" strokeLinecap="round" />
      <rect x="12" y="22" width="24" height="4" rx="2" fill="#ef4444" />
    </>
  ),
  calendar: (
    <>
      <rect x="5" y="8" width="38" height="34" rx="8" fill={W} stroke="#e5e7eb" strokeWidth="2" />
      <path d="M5 16a8 8 0 0 1 8-8h22a8 8 0 0 1 8 8v4H5z" fill="#ef4444" />
      <g fill="#94a3b8">
        <circle cx="15" cy="29" r="2.5" />
        <circle cx="24" cy="29" r="2.5" />
        <circle cx="33" cy="29" r="2.5" />
        <circle cx="15" cy="37" r="2.5" />
        <circle cx="24" cy="37" r="2.5" fill="#ef4444" />
      </g>
    </>
  ),
  adjust: (
    <>
      {sq('#14b8a6')}
      <g stroke={W} strokeWidth="3.2" strokeLinecap="round">
        <path d="M14 16h20M14 24h20M14 32h20" />
      </g>
      <circle cx="19" cy="16" r="3.5" fill="#fde047" />
      <circle cx="30" cy="24" r="3.5" fill="#fda4af" />
      <circle cx="22" cy="32" r="3.5" fill="#a5f3fc" />
    </>
  ),
  approve: (
    <>
      <circle cx="24" cy="24" r="19" fill="#22c55e" />
      <path d="M14 25l7 7 13-14" fill="none" stroke={W} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  bell: (
    <>
      <path d="M24 5a3 3 0 0 1 3 3 12 12 0 0 1 9 11.500V28l4 5v2H8v-2l4-5v-8.500A12 12 0 0 1 21 8a3 3 0 0 1 3-3z" fill="#fbbf24" />
      <path d="M19 38a5 5 0 0 0 10 0z" fill="#d97706" />
    </>
  ),
  data: (
    <>
      <path d="M8 12v24c0 3.500 7 6 16 6s16-2.500 16-6V12z" fill="#3b82f6" />
      <ellipse cx="24" cy="12" rx="16" ry="6" fill="#93c5fd" />
      <path d="M8 22c0 3.500 7 6 16 6s16-2.500 16-6" fill="none" stroke="#bfdbfe" strokeWidth="2.5" />
    </>
  ),
  sparkle: (
    <>
      <path d="M22 4l4.500 13.500L40 22l-13.500 4.500L22 40l-4.500-13.500L4 22l13.500-4.500z" fill="#8b5cf6" />
      <path d="M38 28l1.800 5.200L45 35l-5.200 1.800L38 42l-1.800-5.200L31 35l5.200-1.800z" fill="#fbbf24" />
    </>
  ),
  store: (
    <>
      <rect x="7" y="21" width="34" height="21" rx="4" fill="#fde68a" />
      <rect x="19" y="29" width="10" height="13" rx="2" fill="#b45309" />
      <path d="M6 10h36l3 10a6 6 0 0 1-12 0 6 6 0 0 1-12 0 6 6 0 0 1-12 0 6 6 0 0 1-3-1z" fill="#ef4444" />
      <path d="M18 10l-2 10M30 10l2 10" stroke={W} strokeWidth="2.5" />
    </>
  ),
  tag: (
    <>
      <path d="M5 24V9a4 4 0 0 1 4-4h15l19 19-19 19z" fill="#ec4899" />
      <circle cx="15" cy="15" r="3.500" fill={W} />
    </>
  ),
  building: (
    <>
      <rect x="9" y="6" width="22" height="36" rx="4" fill="#0d9488" />
      <rect x="27" y="18" width="13" height="24" rx="3" fill="#5eead4" />
      <g fill={W}>
        <rect x="14" y="12" width="4" height="4" rx="1" />
        <rect x="22" y="12" width="4" height="4" rx="1" />
        <rect x="14" y="21" width="4" height="4" rx="1" />
        <rect x="22" y="21" width="4" height="4" rx="1" />
        <rect x="17" y="32" width="8" height="10" rx="1.500" />
      </g>
    </>
  ),
  sliders: (
    <>
      {sq('#22c55e')}
      <g stroke={W} strokeWidth="3.200" strokeLinecap="round">
        <path d="M15 14v20M24 14v20M33 14v20" />
      </g>
      <circle cx="15" cy="30" r="3.800" fill="#fde047" />
      <circle cx="24" cy="19" r="3.800" fill="#fda4af" />
      <circle cx="33" cy="27" r="3.800" fill="#a5f3fc" />
    </>
  ),
  clock: (
    <>
      <circle cx="24" cy="24" r="19" fill="#f59e0b" />
      <circle cx="24" cy="24" r="14" fill={W} />
      <path d="M24 15v10l7 4" fill="none" stroke="#b45309" strokeWidth="3.400" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  shield: (
    <>
      <path d="M24 4l16 6v12c0 10-7 17-16 22C15 39 8 32 8 22V10z" fill="#8b5cf6" />
      <path d="M16 24l6 6 11-12" fill="none" stroke={W} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  menu: (
    <>
      <rect x="6" y="6" width="16" height="16" rx="8" fill="#22c55e" />
      <rect x="26" y="6" width="16" height="16" rx="8" fill="#f97316" />
      <rect x="6" y="26" width="16" height="16" rx="8" fill="#3b82f6" />
      <rect x="26" y="26" width="16" height="16" rx="8" fill="#a855f7" />
    </>
  ),
};

// Repairs: an orange tile with a white spanner (its own icon, not the shop)
shapes.wrench = (
  <>
    {sq('#f97316')}
    <g transform="translate(12.5 12.5) scale(1.0)" fill="none" stroke={W} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </g>
  </>
);

export const hasColorIcon = (name) => Object.prototype.hasOwnProperty.call(shapes, name);

export default function ColorIcon({ name, className = 'h-6 w-6' }) {
  if (!hasColorIcon(name)) return <Icon name={name} className={className} />;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {shapes[name]}
    </svg>
  );
}
