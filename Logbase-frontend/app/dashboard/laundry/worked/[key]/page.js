'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getLaundryWorkedItem } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { serviceLabel } from '@/lib/laundry';
import PageHeader from '@/components/PageHeader';
import { ClothTile } from '@/components/ClothIcon';
import { Badge, ErrorBanner, LoadingState, cardClass } from '@/components/ui';

const RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
];

const STATUS = {
  received: ['Received', 'blue'],
  processing: ['Being washed', 'amber'],
  ready: ['Ready', 'green'],
  out_for_delivery: ['Out for delivery', 'teal'],
  collected: ['Finished', 'gray'],
};

function Detail({ label, children }) {
  if (children === '' || children === null || children === undefined) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-gray-900">{children}</dd>
    </div>
  );
}

function ItemDetail() {
  const params = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const key = decodeURIComponent(String(params.key || ''));
  const initial = search.get('range');
  const [range, setRange] = useState(RANGES.some((r) => r.key === initial) ? initial : 'month');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    getLaundryWorkedItem(key, range)
      .then((result) => {
        if (!live) return;
        setData(result);
        setError('');
      })
      .catch((err) => live && setError(err.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [key, range]);

  function pick(next) {
    setRange(next);
    router.replace(`/dashboard/laundry/worked/${encodeURIComponent(key)}?range=${next}`, { scroll: false });
  }

  const name = data ? data.name : key;
  const summary = data ? data.summary : null;
  const services = summary ? Object.entries(summary.byService) : [];

  return (
    <>
      <PageHeader title={name} subtitle="Every piece of this item that was worked on, with all its details" backHref="/dashboard/laundry/worked" backLabel="All items" />
      <ErrorBanner message={error} />

      <div className="mb-4 inline-flex max-w-full overflow-x-auto rounded-xl bg-gray-100 p-1" role="group" aria-label="Period">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => pick(r.key)}
            aria-pressed={range === r.key}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-all duration-200 ${
              range === r.key ? 'bg-white font-medium text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : data ? (
        <div className={loading ? 'opacity-60' : ''}>
          <section className={`${cardClass} mb-4 flex flex-wrap items-center gap-4 p-5`}>
            <ClothTile name={name} size="lg" />
            <div className="grid flex-1 grid-cols-3 gap-3 text-center sm:max-w-md">
              <div>
                <p className="text-2xl font-semibold tabular text-gray-900">{summary.pieces.toLocaleString()}</p>
                <p className="text-xs text-gray-500">{summary.pieces === 1 ? 'piece' : 'pieces'}</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular text-gray-900">{summary.orders.toLocaleString()}</p>
                <p className="text-xs text-gray-500">{summary.orders === 1 ? 'order' : 'orders'}</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular text-gray-900">{formatMoney(summary.value)}</p>
                <p className="text-xs text-gray-500">value</p>
              </div>
            </div>
            {services.length > 0 && (
              <p className="w-full text-xs text-gray-500">
                {services.map(([service, qty]) => `${serviceLabel(service)} ${qty}`).join(' · ')}
              </p>
            )}
          </section>

          {data.rows.length === 0 ? (
            <div className={`${cardClass} px-6 py-12 text-center text-gray-500`}>Nothing of this item was worked on in this period.</div>
          ) : (
            <ul className="space-y-3">
              {data.rows.map((r, idx) => {
                const [statusLabel, tone] = STATUS[r.status] || [r.status, 'gray'];
                return (
                  <li key={`${r.orderId}-${idx}`} className={`${cardClass} p-4`}>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/dashboard/laundry/${r.orderId}`} className="font-semibold text-primary hover:underline">
                          {r.code}
                        </Link>
                        <Badge tone={tone}>{statusLabel}</Badge>
                        {r.express && (
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700">Express</span>
                        )}
                      </div>
                      <p className="text-sm font-semibold tabular text-gray-900">
                        {r.quantity} × {formatMoney(r.price)} = {formatMoney(r.amount)}
                      </p>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
                      <Detail label="Customer">{r.customerName}</Detail>
                      <Detail label="Phone">{r.customerPhone}</Detail>
                      <Detail label="Service">{serviceLabel(r.service)}</Detail>
                      <Detail label="Pieces">{r.quantity}</Detail>
                      <Detail label="Colour">{r.colour}</Detail>
                      <Detail label="Stain">{r.stain}</Detail>
                      <Detail label="Date in">{r.dateIn ? formatDate(r.dateIn) : ''}</Detail>
                      <Detail label="Date out">{r.dateOut ? formatDate(r.dateOut) : r.deliveryDate ? `${formatDate(r.deliveryDate)} (due)` : ''}</Detail>
                      <Detail label="Handover">{r.handover === 'delivery' ? 'Delivery' : r.handover === 'pickup' ? 'Pick-up' : r.handover}</Detail>
                      <Detail label="Received by">{r.receivedBy}</Detail>
                      <Detail label="Remarks">{r.remarks}</Detail>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </>
  );
}

export default function LaundryWorkedItemPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ItemDetail />
    </Suspense>
  );
}
