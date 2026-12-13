'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { Icon } from '@/components/Icons';
import { ErrorBanner, LoadingState, cardClass } from '@/components/ui';
import { getInsights } from '@/lib/api';
import { formatMoney } from '@/lib/format';

const PERIODS = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
];

function Stat({ label, value, note, tone }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className="text-sm font-semibold text-gray-900">{value}</p>
      {note && <p className={`text-[11px] ${tone === 'bad' ? 'text-red-600' : tone === 'good' ? 'text-green-700' : 'text-gray-500'}`}>{note}</p>}
    </div>
  );
}

// "up 12%" / "down 8%" compared with the period before; null means there was nothing to compare with
function trend(change) {
  if (change === null || change === undefined) return { text: 'new this period', tone: 'good' };
  if (change === 0) return { text: 'same as before', tone: '' };
  return change > 0 ? { text: `up ${change}% on before`, tone: 'good' } : { text: `down ${Math.abs(change)}% on before`, tone: 'bad' };
}

function Section({ icon, title, hint, children }) {
  return (
    <section className={`${cardClass} mb-6 p-5`}>
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Icon name={icon} className="h-4 w-4" /> {title}
      </h2>
      {hint && <p className="mb-3 text-xs text-gray-500">{hint}</p>}
      {children}
    </section>
  );
}

function Row({ id, name, children, right }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-gray-100 py-3 first:border-t-0">
      <div className="min-w-0">
        <Link href={`/dashboard/products/${id}`} className="block truncate text-sm font-medium text-gray-900 hover:underline">{name}</Link>
        <div className="mt-0.5 text-xs text-gray-500">{children}</div>
      </div>
      {right && <div className="shrink-0 text-right text-sm font-semibold text-gray-900">{right}</div>}
    </div>
  );
}

function pct(n) {
  return n === null || n === undefined ? '' : `${n}%`;
}

// What sells, what sits, and what earns less than it used to. The administrator only: it shows profit.
export default function InsightsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    setBusy(true);
    getInsights(days)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data && !error) return <LoadingState />;
  const revenue = data ? trend(data.totals.revenueChange) : null;
  const profit = data ? trend(data.totals.profitChange) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Insights" subtitle="What is selling, what is sitting on the shelf, and where your margin is shrinking." backHref="/dashboard/settings" backLabel="Back to settings" />
      <ErrorBanner message={error} />

      <div className="mb-4 flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button key={p.days} type="button" onClick={() => setDays(p.days)} className={`rounded-full border px-3.5 py-1.5 text-sm transition ${days === p.days ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}`}>
            {p.label}
          </button>
        ))}
      </div>

      {data && (
        <div className={busy ? 'opacity-60 transition' : 'transition'}>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Sold" value={formatMoney(data.totals.revenue)} note={revenue.text} tone={revenue.tone} />
            <Stat label="Est. profit" value={formatMoney(data.totals.profit)} note={profit.text} tone={profit.tone} />
            <Stat label="Money stuck in unsold stock" value={formatMoney(data.dead.value)} note={data.dead.count > 0 ? `${data.dead.count} item${data.dead.count === 1 ? '' : 's'}` : 'None'} tone={data.dead.count > 0 ? 'bad' : 'good'} />
            <Stat label="Margins to check" value={String(data.margins.count)} note={data.margins.count > 0 ? 'see below' : 'All healthy'} tone={data.margins.count > 0 ? 'bad' : 'good'} />
          </div>

          <Section icon="sparkle" title="Best sellers" hint={`Ranked by the profit they made in the last ${data.days} days.`}>
            {data.best.length === 0 ? (
              <p className="text-sm text-gray-500">No sales in this period yet.</p>
            ) : (
              data.best.map((b, i) => {
                const t = trend(b.change);
                return (
                  <Row key={b.id} id={b.id} name={`${i + 1}. ${b.name}`} right={formatMoney(b.profit)}>
                    {b.units} sold for {formatMoney(b.revenue)} · <span className={t.tone === 'bad' ? 'text-red-600' : t.tone === 'good' ? 'text-green-700' : ''}>{t.text}</span>
                    {b.inStock !== null && b.inStock <= Math.max(Math.round(b.units / data.days) * 7, 3) && <span className="ml-1 font-medium text-amber-700"> · only {b.inStock} left</span>}
                  </Row>
                );
              })
            )}
          </Section>

          <Section icon="archive" title="Dead stock" hint={`In stock, but nothing sold in the last ${data.days} days. This is cash sitting on your shelf. Think of a discount, a bundle or sending it back.`}>
            {data.dead.items.length === 0 ? (
              <p className="text-sm text-gray-500">Nothing here. Everything you stock has sold recently.</p>
            ) : (
              data.dead.items.map((d) => (
                <Row key={d.id} id={d.id} name={d.name} right={d.value > 0 ? formatMoney(d.value) : null}>
                  {d.quantity} in stock · {d.lastSold ? `last sold ${d.idleDays} days ago` : `never sold, added ${d.idleDays} days ago`}
                </Row>
              ))
            )}
            {data.dead.count > data.dead.items.length && <p className="mt-2 text-xs text-gray-500">And {data.dead.count - data.dead.items.length} more.</p>}
          </Section>

          <Section icon="clock" title="Slow movers" hint="They do sell, but at the current pace the stock would last three months or more. Maybe buy less next time.">
            {data.slow.items.length === 0 ? (
              <p className="text-sm text-gray-500">Nothing is overstocked right now.</p>
            ) : (
              data.slow.items.map((s) => (
                <Row key={s.id} id={s.id} name={s.name} right={s.value > 0 ? formatMoney(s.value) : null}>
                  {s.quantity} in stock · {s.sold} sold · about {s.coverDays} days of stock
                </Row>
              ))
            )}
            {data.slow.count > data.slow.items.length && <p className="mt-2 text-xs text-gray-500">And {data.slow.count - data.slow.items.length} more.</p>}
          </Section>

          <Section icon="alert" title="Margins to check" hint="Items that earn little, lose money, or whose last delivery cost more than the one before. You may need to raise the price.">
            {data.margins.items.length === 0 ? (
              <p className="text-sm text-gray-500">Every item still earns a healthy margin.</p>
            ) : (
              data.margins.items.map((m) => (
                <Row key={m.id} id={m.id} name={m.name} right={`${m.margin}%`}>
                  {m.kind === 'loss' && <span className="font-medium text-red-600">Selling below cost. </span>}
                  {m.kind === 'thin' && <span className="font-medium text-amber-700">Very thin margin. </span>}
                  {m.kind === 'drop' && <span className="font-medium text-amber-700">Margin fell from {pct(m.was)} to {pct(m.margin)}. </span>}
                  Costs {formatMoney(m.cost)}
                  {m.wasCost ? ` (was ${formatMoney(m.wasCost)})` : ''}, sells for {formatMoney(m.price)}.
                </Row>
              ))
            )}
            {data.margins.count > data.margins.items.length && <p className="mt-2 text-xs text-gray-500">And {data.margins.count - data.margins.items.length} more.</p>}
          </Section>

          <p className="text-xs text-gray-400">Profit is an estimate: sales minus what the items cost you. Items with no cost price filled in are left out of the margin checks.</p>
        </div>
      )}
    </div>
  );
}
