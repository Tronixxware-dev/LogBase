'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { listProducts } from '@/lib/api';
import { code128Bars, code128Text } from '@/lib/code128';
import { formatMoney, variantLabel } from '@/lib/format';
import { useShops } from '@/lib/shops';
import { forShop } from '@/lib/shopStorage';
import { useNativeApp } from '@/lib/nativeApp';
import { useUser } from '@/components/UserProvider';
import PageHeader from '@/components/PageHeader';
import { EmptyState, ErrorBanner, LoadingState, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

// Price and barcode labels. Pick products, say how many labels of each, choose the sticker size and print.
// The barcode is the product's own barcode, or its SKU when it has none: both are what LogBase's scanner looks for,
// so a label printed here can be scanned when counting stock.

// sizes in millimetres; the font sizes (pt) and the barcode height (mm) fit the label
const SIZES = {
  s40x25: { name: '40 × 25 mm label roll', w: 40, h: 25, biz: 5, title: 7, price: 11, bar: 8, code: 5 },
  s50x30: { name: '50 × 30 mm label roll', w: 50, h: 30, biz: 5.5, title: 8, price: 13, bar: 10, code: 5.5 },
  s60x40: { name: '60 × 40 mm label roll', w: 60, h: 40, biz: 6.5, title: 10, price: 16, bar: 15, code: 6.5 },
  a4: { name: 'A4 sticker sheet (21 labels, 63.5 × 38.1 mm)', w: 63.5, h: 38.1, biz: 6.5, title: 9.5, price: 15, bar: 14, code: 6.5, sheet: true },
};
const MAX_LABELS = 500;

function Barcode({ code, height }) {
  const { bars, width } = code128Bars(code);
  if (!bars.length) return null;
  const quiet = 10;
  return (
    <svg viewBox={`0 0 ${width + quiet * 2} 10`} preserveAspectRatio="none" shapeRendering="crispEdges" style={{ display: 'block', width: '100%', height: `${height}mm` }} aria-hidden="true">
      {bars.map(([x, w]) => (
        <rect key={x} x={x + quiet} y="0" width={w} height="10" fill="#000" />
      ))}
    </svg>
  );
}

// One sticker. Always black on white, whatever the theme.
function Label({ row, size, show, business }) {
  const s = SIZES[size];
  const code = code128Text(row.code);
  return (
    <div
      className="lb-label"
      style={{
        width: `${s.w}mm`,
        height: `${s.h}mm`,
        boxSizing: 'border-box',
        padding: '1.6mm 2mm',
        background: '#fff',
        color: '#000',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: 'Arial, Helvetica, sans-serif',
        lineHeight: 1.1,
      }}
    >
      <div style={{ minHeight: 0 }}>
        {show.business && business && (
          <div style={{ fontSize: `${s.biz}pt`, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#333' }}>{business}</div>
        )}
        {show.name && (
          <div style={{ fontSize: `${s.title}pt`, fontWeight: 700, marginTop: '0.4mm', maxHeight: `${s.title * 2.3 * 0.3528}mm`, overflow: 'hidden' }}>
            {row.name}
            {row.sub ? <span style={{ fontWeight: 400 }}> · {row.sub}</span> : null}
          </div>
        )}
      </div>
      <div>
        {show.price && <div style={{ fontSize: `${s.price}pt`, fontWeight: 800, marginBottom: '0.6mm' }}>{formatMoney(row.price)}</div>}
        {code ? (
          <>
            <Barcode code={code} height={s.bar} />
            {show.code && <div style={{ fontSize: `${s.code}pt`, textAlign: 'center', letterSpacing: '0.08em', marginTop: '0.3mm', whiteSpace: 'nowrap', overflow: 'hidden' }}>{code}</div>}
          </>
        ) : null}
      </div>
    </div>
  );
}

function LabelMaker() {
  const searchParams = useSearchParams();
  const { settings } = useUser();
  const inApp = useNativeApp();
  const { multiple, scopeReady } = useShops();
  const business = (settings && settings.organization && settings.organization.name) || '';
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [copies, setCopies] = useState({});
  const [size, setSize] = useState('s50x30');
  const [show, setShow] = useState({ business: true, name: true, price: true, code: true });
  const [mounted, setMounted] = useState(false);
  const [preselected, setPreselected] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!scopeReady) return;
    listProducts()
      .then((data) => setProducts(multiple ? forShop(data.products || []) : data.products || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [scopeReady, multiple]);

  // one row per product, or per colour / size when it has them
  const rows = useMemo(() => {
    const out = [];
    for (const p of products) {
      const variants = p.variants || [];
      if (variants.length > 0) {
        for (const v of variants) {
          out.push({
            key: `${p._id}:${v._id}`,
            productId: p._id,
            name: p.name,
            sub: variantLabel(v),
            code: v.sku || p.barcode || p.sku || '',
            price: v.sellingPrice != null ? v.sellingPrice : p.sellingPrice,
            find: [p.name, p.brand, p.sku, p.barcode, v.sku, variantLabel(v)].filter(Boolean).join(' ').toLowerCase(),
          });
        }
      } else {
        out.push({ key: String(p._id), productId: p._id, name: p.name, sub: '', code: p.barcode || p.sku || '', price: p.sellingPrice, find: [p.name, p.brand, p.sku, p.barcode].filter(Boolean).join(' ').toLowerCase() });
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name) || a.sub.localeCompare(b.sub));
  }, [products]);

  // opened from a product's page (…/labels?product=ID): that product starts with one label
  useEffect(() => {
    if (preselected || rows.length === 0) return;
    const wanted = searchParams.get('product');
    setPreselected(true);
    if (!wanted) return;
    const mine = rows.filter((r) => String(r.productId) === wanted);
    if (mine.length) setCopies(Object.fromEntries(mine.map((r) => [r.key, 1])));
  }, [rows, searchParams, preselected]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter((r) => r.find.includes(q)) : rows;
  }, [rows, search]);

  const chosen = useMemo(() => rows.filter((r) => (copies[r.key] || 0) > 0), [rows, copies]);
  const total = chosen.reduce((sum, r) => sum + copies[r.key], 0);
  const tooMany = total > MAX_LABELS;
  const noCode = chosen.filter((r) => !code128Text(r.code)).length;

  const labels = useMemo(() => {
    const list = [];
    for (const r of chosen) for (let i = 0; i < copies[r.key] && list.length < MAX_LABELS; i += 1) list.push(r);
    return list;
  }, [chosen, copies]);

  function setCount(key, value) {
    const n = Math.max(0, Math.min(200, Math.floor(Number(value) || 0)));
    setCopies((c) => ({ ...c, [key]: n }));
  }

  const s = SIZES[size];
  const sheet = Boolean(s.sheet);
  // a long code squeezed into a small sticker gets bars too thin for a scanner to read
  const thin = chosen.filter((r) => {
    const { width } = code128Bars(r.code);
    return width > 0 && (s.w - 4) / (width + 20) < 0.17;
  }).length;
  const toggle = (key) => () => setShow((o) => ({ ...o, [key]: !o[key] }));

  // what the printer gets: only the labels (everything else on the page is hidden while printing)
  const printStyles = `
    .lb-label-print { display: none; }
    @media print {
      @page { size: ${sheet ? 'A4' : `${s.w}mm ${s.h}mm`}; margin: ${sheet ? '15.15mm 0 0 7.2mm' : '0'}; }
      html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
      body > *:not(.lb-label-print) { display: none !important; }
      .lb-label-print { display: ${sheet ? 'flex' : 'block'} !important; ${sheet ? 'flex-wrap: wrap; column-gap: 2.5mm; align-content: flex-start;' : ''} }
      .lb-label-print .lb-label { ${sheet ? '' : 'break-after: page; page-break-after: always;'} break-inside: avoid; }
      .lb-label-print .lb-label:last-child { break-after: auto; page-break-after: auto; }
    }`;

  return (
    <>
      <style>{printStyles}</style>
      <PageHeader
        title="Print labels"
        subtitle="Price and barcode stickers for your products. The barcode is the product's barcode, or its SKU if it has none."
        action={
          inApp ? undefined : (
            <button type="button" onClick={() => window.print()} disabled={labels.length === 0 || tooMany} className={`${primaryButtonClass} disabled:opacity-50`}>
              Print {labels.length > 0 ? `${labels.length} label${labels.length === 1 ? '' : 's'}` : 'labels'}
            </button>
          )
        }
      />

      <ErrorBanner message={error} />

      {inApp && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          Printing works from a computer. Open <span className="font-medium">mylogbase.com/dashboard/labels</span> on your laptop, pick the same products and print. You can use this screen to check how the labels will look.
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState message="You have no products yet. Add a product, then come back to print its label." icon="products" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          <section className={`${cardClass} p-4 sm:p-5`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" className={`${inputClass} min-w-0 flex-1`} aria-label="Search products" />
              <button type="button" className={secondaryButtonClass} onClick={() => setCopies((c) => ({ ...c, ...Object.fromEntries(shown.map((r) => [r.key, c[r.key] || 1])) }))}>
                Pick all shown
              </button>
              <button type="button" className={secondaryButtonClass} onClick={() => setCopies({})}>
                Clear
              </button>
            </div>
            <ul className="max-h-[32rem] divide-y divide-gray-100 overflow-y-auto">
              {shown.map((r) => {
                const has = Boolean(code128Text(r.code));
                const n = copies[r.key] || 0;
                return (
                  <li key={r.key} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {r.name}
                        {r.sub ? <span className="font-normal text-gray-500"> · {r.sub}</span> : null}
                      </p>
                      <p className="truncate text-xs text-gray-500">
                        {formatMoney(r.price)} · {has ? <span className="font-mono">{code128Text(r.code)}</span> : <span className="text-amber-700">no barcode or SKU</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button type="button" aria-label="One less label" onClick={() => setCount(r.key, n - 1)} className="h-9 w-9 rounded-lg border border-gray-300 text-lg leading-none text-gray-700 active:scale-95">
                        −
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="200"
                        value={n}
                        onChange={(e) => setCount(r.key, e.target.value)}
                        aria-label={`Labels for ${r.name}`}
                        className="h-9 w-14 rounded-lg border border-gray-300 bg-white text-center text-sm text-gray-900"
                      />
                      <button type="button" aria-label="One more label" onClick={() => setCount(r.key, n + 1)} className="h-9 w-9 rounded-lg border border-gray-300 text-lg leading-none text-gray-700 active:scale-95">
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No product matches that.</li>}
            </ul>
          </section>

          <section className="space-y-4">
            <div className={`${cardClass} space-y-4 p-4 sm:p-5`}>
              <div>
                <label htmlFor="label-size" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Sticker size
                </label>
                <select id="label-size" value={size} onChange={(e) => setSize(e.target.value)} className={inputClass}>
                  {Object.entries(SIZES).map(([key, v]) => (
                    <option key={key} value={key}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-gray-400">{sheet ? 'Print on A4 sticker paper at 100% (actual size), not "fit to page".' : 'In the print window choose your label printer and set margins to None and scale to 100%.'}</p>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium text-gray-700">Show on the label</p>
                <div className="grid grid-cols-2 gap-2 text-sm text-gray-700">
                  {[
                    ['business', 'Shop name'],
                    ['name', 'Product name'],
                    ['price', 'Price'],
                    ['code', 'Number under the barcode'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                      <input type="checkbox" checked={show[key]} onChange={toggle(key)} className="h-4 w-4 accent-teal-600" />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
              {noCode > 0 && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{noCode === 1 ? '1 picked product has' : `${noCode} picked products have`} no barcode or SKU, so its label has no bars. Add a SKU on the product page to get a scannable label.</p>}
              {thin > 0 && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{thin === 1 ? '1 picked product has' : `${thin} picked products have`} a code too long for this sticker size, so a scanner may not read it. Choose a bigger sticker or a shorter SKU.</p>}
              {tooMany && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">That is more than {MAX_LABELS} labels. Print in smaller batches.</p>}
            </div>

            <div className={`${cardClass} p-4 sm:p-5`}>
              <p className="mb-3 text-sm font-medium text-gray-700">{labels.length === 0 ? 'Preview' : `Preview · ${total} label${total === 1 ? '' : 's'}`}</p>
              {labels.length === 0 ? (
                <p className="text-sm text-gray-500">Pick a product and set how many labels you want.</p>
              ) : (
                <div className="flex flex-wrap gap-3 rounded-xl bg-gray-100 p-3">
                  {labels.slice(0, 6).map((r, i) => (
                    <div key={`${r.key}-${i}`} className="shadow-sm ring-1 ring-black/10">
                      <Label row={r} size={size} show={show} business={business} />
                    </div>
                  ))}
                  {labels.length > 6 && <p className="self-center text-xs text-gray-500">and {labels.length - 6} more</p>}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {mounted &&
        createPortal(
          <div className="lb-label-print" aria-hidden="true">
            {labels.map((r, i) => (
              <Label key={`${r.key}-${i}`} row={r} size={size} show={show} business={business} />
            ))}
          </div>,
          document.body
        )}
    </>
  );
}

export default function LabelsPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <LabelMaker />
    </Suspense>
  );
}
