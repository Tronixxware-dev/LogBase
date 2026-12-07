'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getLaundryWorked } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import LaundryTabs from '@/components/LaundryTabs';
import PageHeader from '@/components/PageHeader';
import { ClothTile } from '@/components/ClothIcon';
import { ErrorBanner, LoadingState, cardClass, inputClass } from '@/components/ui';

const RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
];

const GROUPS = [
  { key: 'all', label: 'All' },
  { key: 'shirts', label: 'Shirts' },
  { key: 'trousers', label: 'Trousers' },
  { key: 'other', label: 'Other items' },
];

const GROUP_LABEL = { shirts: 'Shirt', trousers: 'Trousers', other: 'Other' };

function Pills({ options, value, onChange, label }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-gray-100 p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-all duration-200 ${
            value === o.key ? 'bg-white font-medium text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Owner only: every clothing item on the list as a card, with the pieces worked on. Open a card to see each piece with all its details.
export default function LaundryWorkedPage() {
  const [range, setRange] = useState('month');
  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // arriving from the overview box keeps the period that was chosen there
  useEffect(() => {
    try {
      const wanted = new URLSearchParams(window.location.search).get('range');
      if (RANGES.some((r) => r.key === wanted)) setRange(wanted);
    } catch (e) {
      // keep the default period
    }
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    getLaundryWorked(range)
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
  }, [range]);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ? data.items : []).filter((i) => (group === 'all' || i.group === group) && (!q || i.name.toLowerCase().includes(q)));
  }, [data, group, search]);

  return (
    <>
      <PageHeader title="Items worked on" subtitle="Every clothing item on your list, with the pieces worked on. Open a card to see each piece." />
      <LaundryTabs />
      <ErrorBanner message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pills options={RANGES} value={range} onChange={setRange} label="Period" />
        <Pills options={GROUPS} value={group} onChange={setGroup} label="Kind of item" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search an item"
          aria-label="Search an item"
          className={`${inputClass} w-full sm:w-56`}
        />
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : data ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Shirts', data.totals.shirts],
              ['Trousers', data.totals.trousers],
              ['Other items', data.totals.other],
              ['All pieces', data.totals.pieces],
            ].map(([label, value]) => (
              <div key={label} className={`${cardClass} p-4`}>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular text-gray-900">{Number(value).toLocaleString()}</p>
              </div>
            ))}
          </div>

          <p className="mb-3 text-sm text-gray-500">
            Showing <span className="font-semibold tabular text-gray-900">{items.length}</span> of{' '}
            <span className="font-semibold tabular text-gray-900">{data.items.length}</span> items from{' '}
            <span className="font-semibold tabular text-gray-900">{data.orderCount}</span> orders
          </p>

          {items.length === 0 ? (
            <div className={`${cardClass} px-6 py-12 text-center text-gray-500`}>No item matches.</div>
          ) : (
            <ul className={`grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
              {items.map((i) => (
                <li key={i.key}>
                  <Link
                    href={`/dashboard/laundry/worked/${encodeURIComponent(i.key)}?range=${range}`}
                    className={`${cardClass} group flex items-center gap-3 p-4 transition hover:border-primary/40 hover:shadow-md ${i.pieces === 0 ? 'opacity-70' : ''}`}
                  >
                    <ClothTile name={i.name} size="lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-gray-900">{i.name}</span>
                      <span className="block text-xs text-gray-500">
                        {GROUP_LABEL[i.group] || 'Other'} · {i.orders} {i.orders === 1 ? 'order' : 'orders'}
                        {i.pieces > 0 ? ` · ${formatMoney(i.value)}` : ''}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-2xl font-semibold tabular text-gray-900">{i.pieces.toLocaleString()}</span>
                      <span className="block text-[11px] uppercase tracking-wide text-gray-400">{i.pieces === 1 ? 'piece' : 'pieces'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </>
  );
}
