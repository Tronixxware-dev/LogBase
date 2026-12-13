'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import ScanButton from '@/components/BarcodeScanner';
import { Icon } from '@/components/Icons';
import { ErrorBanner, LoadingState, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { useUser } from '@/components/UserProvider';
import { useShops } from '@/lib/shops';
import { forShop } from '@/lib/shopStorage';
import { createStockAdjustment, listProducts } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { notifySuccess } from '@/lib/feedback';
import { clearCount, findByCode, loadCount, rowKey, saveCount, searchProducts, systemQuantity, unitCost } from '@/lib/stockCount';

const label = (v) => [v.color, v.size].filter(Boolean).join(' / ');

// Walk the shelves with the phone: scan each item (or search it) and LogBase counts. The system's numbers stay hidden while
// you count, so the count is honest. At the end you see what is short or extra, and one tap updates the stock.
export default function StockCountPage() {
  const { isOwner } = useUser();
  const { active, multiple, scopeShop, scopeReady } = useShops();
  const [products, setProducts] = useState([]);
  const [count, setCount] = useState({ startedAt: null, rows: [] });
  const [mode, setMode] = useState('count'); // count | review | done
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typed, setTyped] = useState('');
  const [skipped, setSkipped] = useState({}); // review: rows the person chose not to update
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const productsRef = useRef([]);
  const countRef = useRef(count);

  const shopId = scopeShop || '';

  const fetchProducts = useCallback(async () => {
    const data = await listProducts();
    const list = forShop(data.products || []).sort((a, b) => a.name.localeCompare(b.name));
    productsRef.current = list;
    setProducts(list);
    return list;
  }, []);

  useEffect(() => {
    if (!scopeReady) return;
    fetchProducts()
      .then(() => {
        const saved = loadCount(shopId);
        countRef.current = saved;
        setCount(saved);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [scopeReady, shopId, fetchProducts]);

  function commit(next) {
    countRef.current = next;
    setCount(next);
    saveCount(shopId, next);
  }

  // adds one to the row for this product / colour (a new row starts at 1)
  function addOne(product, variant) {
    const current = countRef.current;
    const key = rowKey(product._id, variant ? variant._id : '');
    const existing = current.rows.find((r) => r.key === key);
    if (existing) {
      commit({ ...current, rows: [{ ...existing, counted: existing.counted + 1 }, ...current.rows.filter((r) => r.key !== key)] });
      return `${existing.name}${existing.label ? ` (${existing.label})` : ''}: ${existing.counted + 1}`;
    }
    const system = variant ? Number(variant.quantity) || 0 : Number(product.quantity) || 0;
    const row = { key, productId: product._id, variantId: variant ? variant._id : '', name: product.name, label: variant ? label(variant) : '', counted: 1, systemAtScan: system };
    commit({ startedAt: current.startedAt || new Date().toISOString(), rows: [row, ...current.rows] });
    return `${product.name}${row.label ? ` (${row.label})` : ''}: 1`;
  }

  // a code from the camera (or typed): returns the line shown under the camera
  function handleCode(code) {
    const hit = findByCode(productsRef.current, code);
    if (!hit) return `No product has the barcode ${code}`;
    if (hit.needsVariant) return `${hit.product.name} has colours / sizes: search it by name to count each one`;
    return addOne(hit.product, hit.variant);
  }

  function submitTyped(e) {
    e.preventDefault();
    const code = typed.trim();
    if (!code) return;
    const reply = handleCode(code);
    setTyped('');
    setError(reply.startsWith('No product') || reply.includes('search it by name') ? reply : '');
  }

  function setCounted(key, value) {
    const n = value === '' ? 0 : Math.max(0, Math.floor(Number(value) || 0));
    commit({ ...countRef.current, rows: countRef.current.rows.map((r) => (r.key === key ? { ...r, counted: n } : r)) });
  }

  function removeRow(key) {
    const rows = countRef.current.rows.filter((r) => r.key !== key);
    if (rows.length === 0) clearCount(shopId);
    commit({ startedAt: rows.length ? countRef.current.startedAt : null, rows });
  }

  async function startReview() {
    setError('');
    try {
      await fetchProducts(); // the numbers as they are now
      setSkipped({});
      setMode('review');
    } catch (err) {
      setError(err.message);
    }
  }

  const review = useMemo(() => {
    const rows = count.rows.map((r) => {
      const system = systemQuantity(products, r);
      return { ...r, system, diff: system === null ? 0 : r.counted - system, changed: system !== null && system !== r.systemAtScan, cost: unitCost(products, r) };
    });
    const differing = rows.filter((r) => r.diff !== 0 && r.system !== null);
    const countedIds = new Set(count.rows.map((r) => r.productId));
    return {
      rows,
      differing,
      same: rows.filter((r) => r.diff === 0 && r.system !== null).length,
      short: differing.filter((r) => r.diff < 0).reduce((s, r) => s + -r.diff, 0),
      extra: differing.filter((r) => r.diff > 0).reduce((s, r) => s + r.diff, 0),
      value: differing.reduce((s, r) => s + r.diff * r.cost, 0),
      notCounted: products.filter((p) => !countedIds.has(p._id)).length,
    };
  }, [count.rows, products]);

  async function apply() {
    setSaving(true);
    setError('');
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    let applied = 0;
    let waiting = 0;
    const failed = [];
    for (const r of review.differing) {
      if (skipped[r.key]) continue;
      try {
        const data = await createStockAdjustment({ product: r.productId, variant: r.variantId || undefined, type: 'count', quantity: r.counted, note: `Stock count, ${date}` });
        if (data.approvalRequired) waiting += 1;
        else applied += 1;
        removeRowSilently(r.key);
      } catch (err) {
        failed.push({ name: r.label ? `${r.name} (${r.label})` : r.name, message: err.message });
      }
    }
    setSaving(false);
    setResult({ applied, waiting, failed, skipped: review.differing.filter((r) => skipped[r.key]).length, same: review.same });
    if (failed.length === 0) {
      clearCount(shopId);
      commit({ startedAt: null, rows: [] });
      setMode('done');
      notifySuccess('Stock count saved', applied > 0 ? `${applied} item${applied === 1 ? '' : 's'} updated` : 'Nothing needed changing');
    } else {
      // what is left stays in the count so it can be tried again
      await fetchProducts().catch(() => {});
      setError('Some items could not be updated. They are listed below: fix them or skip them, then try again.');
    }
  }

  function removeRowSilently(key) {
    commit({ ...countRef.current, rows: countRef.current.rows.filter((r) => r.key !== key) });
  }

  function startOver() {
    if (typeof window !== 'undefined' && !window.confirm('Throw away this count and start again?')) return;
    clearCount(shopId);
    commit({ startedAt: null, rows: [] });
    setMode('count');
    setResult(null);
  }

  if (loading) return <LoadingState />;

  const found = searchProducts(products, search);
  const totalCounted = count.rows.reduce((s, r) => s + r.counted, 0);

  if (mode === 'done' && result) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Stock count done" backHref="/dashboard/stock-activities" backLabel="Stock activities" />
        <div className={`${cardClass} p-6 text-center`}>
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-700">
            <Icon name="check" className="h-6 w-6" />
          </span>
          <p className="text-base font-semibold text-gray-900">{result.applied > 0 ? `${result.applied} item${result.applied === 1 ? '' : 's'} updated` : 'Everything matched'}</p>
          <p className="mt-1 text-sm text-gray-500">
            {result.same > 0 && `${result.same} already matched. `}
            {result.skipped > 0 && `${result.skipped} skipped. `}
            {result.waiting > 0 && `${result.waiting} sent to the administrator for approval.`}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/dashboard/stock-activities" className={secondaryButtonClass}>See the changes</Link>
            <button type="button" onClick={() => { setMode('count'); setResult(null); }} className={primaryButtonClass}>Count again</button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'review') {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Check the count" subtitle="Here is what you counted against what LogBase had." />
        <ErrorBanner message={error} />
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Items counted', String(review.rows.length)],
            ['Matched', String(review.same)],
            ['Short', String(review.short)],
            ['Extra', String(review.extra)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-[11px] text-gray-500">{k}</p>
              <p className={`text-base font-semibold ${k === 'Short' && review.short > 0 ? 'text-red-600' : k === 'Extra' && review.extra > 0 ? 'text-green-700' : 'text-gray-900'}`}>{v}</p>
            </div>
          ))}
        </div>
        {isOwner && review.value !== 0 && (
          <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${review.value < 0 ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
            At cost price, the difference is {review.value < 0 ? 'a loss of' : 'a gain of'} <strong>{formatMoney(Math.abs(review.value))}</strong>.
          </p>
        )}

        {review.differing.length === 0 ? (
          <p className={`${cardClass} mb-4 p-5 text-sm text-gray-600`}>Everything you counted matches the system. Nothing needs to change.</p>
        ) : (
          <div className="mb-4 space-y-2">
            {review.differing.map((r) => (
              <div key={r.key} className={`${cardClass} flex items-center gap-3 p-3 ${skipped[r.key] ? 'opacity-50' : ''}`}>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${r.diff < 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>{r.diff < 0 ? `Short ${-r.diff}` : `Extra ${r.diff}`}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{r.name}{r.label ? ` (${r.label})` : ''}</p>
                  <p className="text-xs text-gray-500">System {r.system}, you counted {r.counted}</p>
                  {r.changed && <p className="text-xs text-amber-700">The system number changed since you counted it (a sale or delivery). Check it again.</p>}
                </div>
                <button type="button" onClick={() => setSkipped((s) => ({ ...s, [r.key]: !s[r.key] }))} className="shrink-0 text-xs font-medium text-gray-500 underline-offset-2 hover:underline">
                  {skipped[r.key] ? 'Include' : 'Skip'}
                </button>
              </div>
            ))}
          </div>
        )}
        {review.notCounted > 0 && <p className="mb-4 text-xs text-gray-500">{review.notCounted} product{review.notCounted === 1 ? ' was' : 's were'} not counted. Their stock stays as it is.</p>}
        {result && result.failed.length > 0 && (
          <ul className="mb-4 space-y-1 rounded-xl bg-red-50 p-3 text-xs text-red-700">
            {result.failed.map((f) => (
              <li key={f.name}><strong>{f.name}:</strong> {f.message}</li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode('count')} className={secondaryButtonClass}>Back to counting</button>
          <button type="button" onClick={apply} disabled={saving || review.differing.every((r) => skipped[r.key])} className={`${primaryButtonClass} flex-1`}>
            {saving ? 'Updating…' : review.differing.length === 0 ? 'Finish' : `Update the stock for ${review.differing.filter((r) => !skipped[r.key]).length} item${review.differing.filter((r) => !skipped[r.key]).length === 1 ? '' : 's'}`}
          </button>
        </div>
        {review.differing.length === 0 && (
          <button type="button" onClick={() => { clearCount(shopId); commit({ startedAt: null, rows: [] }); setResult({ applied: 0, waiting: 0, failed: [], skipped: 0, same: review.same }); setMode('done'); }} className="mt-3 text-sm text-gray-500 underline-offset-2 hover:underline">
            Close this count
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Stock count"
        subtitle={multiple && active ? `Counting the stock of ${active.name}. Scan each item, or search for it.` : 'Scan each item on the shelf, or search for it. The system numbers stay hidden until you finish.'}
        backHref="/dashboard/stock-activities"
        backLabel="Stock activities"
      />
      <ErrorBanner message={error} />

      <div className={`${cardClass} mb-4 space-y-3 p-4`}>
        <div className="flex gap-2">
          <ScanButton kind="product" continuous label="Scan items" title="Scan the barcodes of the items you count" onScan={handleCode} className="!bg-black !text-white !border-black px-4 py-2.5" />
          <form onSubmit={submitTyped} className="flex flex-1 gap-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type or scan a barcode, then press Enter" className={`${inputClass} !py-2.5`} inputMode="text" aria-label="Barcode" />
          </form>
        </div>
        <div>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Or search an item by name" className={inputClass} aria-label="Search items" />
          {found.length > 0 && (
            <ul className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200">
              {found.map((p) => (
                <li key={p._id} className="bg-white">
                  {(p.variants || []).length > 0 ? (
                    <div className="px-3 py-2">
                      <p className="text-sm font-medium text-gray-900">{p.name}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {p.variants.map((v) => (
                          <button key={v._id} type="button" onClick={() => addOne(p, v)} className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 active:scale-95">
                            + {label(v)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => { addOne(p, null); setSearch(''); }} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-gray-50">
                      <span className="font-medium text-gray-900">{p.name}</span>
                      <span className="text-xs text-gray-500">+ count 1</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {count.rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">Nothing counted yet. Scan the first item, or search for it above.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-gray-600">{count.rows.length} item{count.rows.length === 1 ? '' : 's'}, {totalCounted} counted in all</p>
          <div className="mb-4 space-y-2">
            {count.rows.map((r) => (
              <div key={r.key} className={`${cardClass} flex items-center gap-3 p-3`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{r.name}</p>
                  {r.label && <p className="text-xs text-gray-500">{r.label}</p>}
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setCounted(r.key, r.counted - 1)} aria-label="One less" className="h-9 w-9 rounded-lg border border-gray-300 text-lg leading-none text-gray-700 active:scale-95">−</button>
                  <input inputMode="numeric" value={r.counted} onChange={(e) => setCounted(r.key, e.target.value.replace(/\D/g, ''))} aria-label={`Counted ${r.name}`} className={`${inputClass} !h-9 !w-16 !px-1 !py-0 text-center`} />
                  <button type="button" onClick={() => setCounted(r.key, r.counted + 1)} aria-label="One more" className="h-9 w-9 rounded-lg border border-gray-300 text-lg leading-none text-gray-700 active:scale-95">+</button>
                </div>
                <button type="button" onClick={() => removeRow(r.key)} aria-label={`Remove ${r.name}`} className="rounded-lg p-1.5 text-gray-400 hover:text-gray-700">
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={startOver} className={secondaryButtonClass}>Start again</button>
            <button type="button" onClick={startReview} className={`${primaryButtonClass} flex-1`}>Finish and check</button>
          </div>
          <p className="mt-3 text-xs text-gray-500">Your count is saved on this phone, so you can close the app and carry on later. It is best to count when nothing is being sold.</p>
        </>
      )}
    </div>
  );
}
