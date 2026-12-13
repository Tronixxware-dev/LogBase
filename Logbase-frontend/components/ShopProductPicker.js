'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getShopProducts, setShopProducts } from '@/lib/api';
import { naira } from '@/lib/site';
import { cardClass, inputClass } from '@/components/ui';

function thumb(url) {
  return typeof url === 'string' && url.includes('/upload/') ? url.replace('/upload/', '/upload/w_120,h_120,c_fill,q_auto,f_auto/') : url;
}

// "Products in your shop": tick the products you already have to show them to customers, or add a new one.
// Each change is saved straight away.
export default function ShopProductPicker({ onCount }) {
  const [products, setProducts] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getShopProducts()
      .then((d) => alive && setProducts(d.products))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  const shownCount = products ? products.filter((p) => p.showOnline).length : 0;
  useEffect(() => {
    if (products && onCount) onCount(shownCount);
  }, [products, shownCount, onCount]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products || []).filter((p) => !q || `${p.name} ${p.category}`.toLowerCase().includes(q));
  }, [products, query]);

  // saves the change; puts the tick back if it could not be saved
  async function change(ids, show) {
    if (ids.length === 0) return;
    setError('');
    const before = products;
    const set = new Set(ids);
    setProducts((cur) => cur.map((p) => (set.has(p.id) ? { ...p, showOnline: show } : p)));
    setBusy(true);
    try {
      await setShopProducts(ids, show);
    } catch (err) {
      setProducts(before);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${cardClass} mb-6 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-gray-900">Products in your shop</h2>
          <p className="mt-0.5 text-sm text-gray-500">Tick the products you want customers to see. Your cost price and how many you have are never shown.</p>
        </div>
        <Link href="/dashboard/products/new?online=1" className="shrink-0 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-white transition active:scale-95">
          Add a new product
        </Link>
      </div>

      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!products ? (
        <p className="py-8 text-center text-sm text-gray-500">{error ? '' : 'Loading your products…'}</p>
      ) : products.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">You have no products yet. Add one and it will show here.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your products" className={`${inputClass} min-w-0 flex-1`} />
            <button type="button" disabled={busy} onClick={() => change(visible.filter((p) => !p.showOnline).map((p) => p.id), true)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition active:scale-95 disabled:opacity-50">
              Show all
            </button>
            <button type="button" disabled={busy} onClick={() => change(visible.filter((p) => p.showOnline).map((p) => p.id), false)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition active:scale-95 disabled:opacity-50">
              Hide all
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {shownCount} of {products.length} showing{query.trim() ? ` · Show all and Hide all only change the ${visible.length} matching your search` : ''}
          </p>

          <ul className="mt-2 divide-y divide-gray-100">
            {visible.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 py-3">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb(p.image)} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-gray-200 object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-[10px] text-gray-400">No photo</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{p.name}</span>
                    <span className="block text-xs text-gray-500">
                      {naira(p.price)} · {p.inStock ? 'In stock' : 'Out of stock'}
                      {!p.image && p.showOnline ? ' · Add a photo so it sells better' : ''}
                    </span>
                  </span>
                  <input type="checkbox" checked={p.showOnline} disabled={busy} onChange={(e) => change([p.id], e.target.checked)} className="h-5 w-5 shrink-0" aria-label={`Show ${p.name} in my online shop`} />
                </label>
              </li>
            ))}
            {visible.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No product matches your search.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
