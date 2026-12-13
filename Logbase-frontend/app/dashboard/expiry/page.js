'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { Icon } from '@/components/Icons';
import { ErrorBanner, LoadingState, cardClass } from '@/components/ui';
import { useUser } from '@/components/UserProvider';
import { getExpiry } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';

const WINDOWS = [
  { days: 30, label: 'Next 30 days' },
  { days: 60, label: 'Next 60 days' },
  { days: 90, label: 'Next 90 days' },
];

function when(daysLeft) {
  if (daysLeft < 0) return `expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago`;
  if (daysLeft === 0) return 'expires today';
  if (daysLeft === 1) return 'expires tomorrow';
  return `expires in ${daysLeft} days`;
}

function Stat({ label, value, note, tone }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className={`text-sm font-semibold ${tone === 'bad' ? 'text-red-600' : 'text-gray-900'}`}>{value}</p>
      {note && <p className="text-[11px] text-gray-500">{note}</p>}
    </div>
  );
}

function Section({ icon, title, hint, tone, children }) {
  return (
    <section className={`${cardClass} mb-6 p-5 ${tone === 'bad' ? 'border-red-200' : ''}`}>
      <h2 className={`mb-1 flex items-center gap-2 text-sm font-semibold ${tone === 'bad' ? 'text-red-700' : 'text-gray-900'}`}>
        <Icon name={icon} className="h-4 w-4" /> {title}
      </h2>
      {hint && <p className="mb-3 text-xs text-gray-500">{hint}</p>}
      {children}
    </section>
  );
}

function Batch({ item, tone, showValue, canWriteOff }) {
  const name = item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name;
  return (
    <div className="flex items-start justify-between gap-3 border-t border-gray-100 py-3 first:border-t-0">
      <div className="min-w-0">
        <Link href={`/dashboard/products/${item.productId}`} className="block truncate text-sm font-medium text-gray-900 hover:underline">
          {name}
        </Link>
        <p className="mt-0.5 text-xs text-gray-500">
          {item.units} {item.units === 1 ? 'unit' : 'units'}
          {item.batchNumber ? ` · batch ${item.batchNumber}` : ''} · {formatDate(item.expiryDate)}
        </p>
        <p className={`mt-0.5 text-xs font-medium ${tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-700' : 'text-gray-500'}`}>
          {when(item.daysLeft)}
          {tone === 'bad' && canWriteOff && (
            <>
              {' · '}
              <Link href="/dashboard/adjust-stock" className="underline">
                Write off
              </Link>
            </>
          )}
        </p>
      </div>
      {showValue && item.value > 0 && <p className="shrink-0 text-sm font-semibold text-gray-900">{formatMoney(item.value)}</p>}
    </div>
  );
}

// Goods that have expired or are about to, from the expiry dates typed on purchases. Everyone who looks after stock can see it.
export default function ExpiryPage() {
  const { can, isOwner } = useUser();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    setBusy(true);
    getExpiry(days)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data && !error) return <LoadingState />;
  const showValue = isOwner;
  const canWriteOff = can('adjustStock');
  const none = data && data.expired.count === 0 && data.soon.count === 0 && data.later.count === 0;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Expiry dates" subtitle="Goods that have expired or are about to, so nothing is sold past its date." />
      <ErrorBanner message={error} />

      <div className="mb-4 flex flex-wrap gap-2">
        {WINDOWS.map((w) => (
          <button key={w.days} type="button" onClick={() => setDays(w.days)} className={`rounded-full border px-3.5 py-1.5 text-sm transition ${days === w.days ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}`}>
            {w.label}
          </button>
        ))}
      </div>

      {data && (
        <div className={busy ? 'opacity-60 transition' : 'transition'}>
          {none ? (
            <section className={`${cardClass} p-5`}>
              <p className="text-sm font-semibold text-gray-900">No expiry dates yet</p>
              <p className="mt-1 text-sm text-gray-600">
                When you record a purchase of food, drinks, medicine or cosmetics, type the expiry date under the product. LogBase will then warn you before the goods expire, and show which batch to sell first.
              </p>
              {can('managePurchases') && (
                <Link href="/dashboard/purchases/new" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
                  Record a purchase
                </Link>
              )}
            </section>
          ) : (
            <>
              <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Expired, still in stock" value={`${data.expired.units} unit${data.expired.units === 1 ? '' : 's'}`} note={showValue && data.expired.value > 0 ? `${formatMoney(data.expired.value)} at cost` : `${data.expired.count} batch${data.expired.count === 1 ? '' : 'es'}`} tone={data.expired.count > 0 ? 'bad' : undefined} />
                <Stat label={`Expiring in ${data.days} days`} value={`${data.soon.units} unit${data.soon.units === 1 ? '' : 's'}`} note={showValue && data.soon.value > 0 ? `${formatMoney(data.soon.value)} at cost` : `${data.soon.count} batch${data.soon.count === 1 ? '' : 'es'}`} />
                <Stat label="Later" value={`${data.later.units} unit${data.later.units === 1 ? '' : 's'}`} note={`${data.later.count} batch${data.later.count === 1 ? '' : 'es'}`} />
              </div>

              <Section icon="alert" tone="bad" title="Expired" hint="Take these off the shelf. Do not sell them. Record them as written off so your stock is right.">
                {data.expired.items.length === 0 ? <p className="text-sm text-gray-500">Nothing in stock has expired.</p> : data.expired.items.map((b) => <Batch key={b.purchaseId} item={b} tone="bad" showValue={showValue} canWriteOff={canWriteOff} />)}
              </Section>

              <Section icon="clock" title={`Expiring in the next ${data.days} days`} hint="Sell these first. A discount now is better than a loss later.">
                {data.soon.items.length === 0 ? <p className="text-sm text-gray-500">Nothing expires in this time.</p> : data.soon.items.map((b) => <Batch key={b.purchaseId} item={b} tone="warn" showValue={showValue} />)}
              </Section>

              {data.later.items.length > 0 && (
                <Section icon="calendar" title="Later" hint="In stock, expiring after that.">
                  {data.later.items.map((b) => (
                    <Batch key={b.purchaseId} item={b} showValue={false} />
                  ))}
                </Section>
              )}

              <p className="text-xs text-gray-400">
                These are estimates. LogBase assumes the goods that expire first are sold first, so what is left in stock is the batches that expire last. If the shelf is not sold oldest-first, do a stock count.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
