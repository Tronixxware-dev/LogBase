'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { getPublicShop } from '@/lib/api';
import { naira } from '@/lib/site';
import { LoadingState } from '@/components/ui';

// Smaller, lighter copies of Cloudinary pictures
function thumb(url, width = 600) {
  return typeof url === 'string' && url.includes('/upload/') ? url.replace('/upload/', `/upload/w_${width},q_auto,f_auto/`) : url;
}

function whatsappLink(number, text) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function priceText(p) {
  return `${p.hasRange ? 'From ' : ''}${naira(p.price)}`;
}

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.1.9.9-3.02-.2-.31a8.2 8.2 0 1 1 6.9 3.76Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.12-.56.12-.17.25-.64.8-.78.97-.14.17-.29.19-.54.06a6.7 6.7 0 0 1-3.3-2.9c-.25-.43.25-.4.72-1.34.08-.17.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.48-.4-.42-.56-.43h-.48a.93.93 0 0 0-.67.31c-.23.25-.88.86-.88 2.1s.9 2.43 1.03 2.6c.12.17 1.77 2.7 4.3 3.79 1.6.69 2.23.75 3.03.63.49-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.17-.48-.29Z" />
    </svg>
  );
}

function ProductSheet({ product, shop, onClose }) {
  const [pick, setPick] = useState('');
  const price = pick ? (product.options.find((o) => o.label === pick) || {}).price ?? product.price : product.price;
  const message = `Hello ${shop.name}, I would like to order ${product.name}${pick ? ` (${pick})` : ''} for ${naira(price)}. Is it available?`;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={product.name}>
        {product.images.length > 0 && (
          <div className="-mx-1 mb-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1">
            {product.images.map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={thumb(u, 900)} alt={product.name} className="aspect-square w-full shrink-0 snap-center rounded-2xl object-cover" />
            ))}
          </div>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">{product.name}</h2>
            {(product.brand || product.category) && <p className="text-sm text-gray-500">{[product.brand, product.category].filter(Boolean).join(' · ')}</p>}
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-600" aria-label="Close">
            Close
          </button>
        </div>
        <p className="mt-2 text-xl font-bold text-gray-900">{pick ? naira(price) : priceText(product)}</p>
        {!product.inStock && <p className="mt-1 text-sm font-medium text-red-600">Sold out. You can still ask when it is back.</p>}
        {product.description && <p className="mt-3 whitespace-pre-line text-sm text-gray-600">{product.description}</p>}

        {product.options.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium text-gray-900">Choose an option</p>
            <div className="flex flex-wrap gap-2">
              {product.options.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  onClick={() => setPick(pick === o.label ? '' : o.label)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition ${pick === o.label ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-gray-300 text-gray-700'}`}
                >
                  {o.label || 'Standard'}
                </button>
              ))}
            </div>
          </div>
        )}

        {product.packs.length > 0 && (
          <p className="mt-4 text-sm text-gray-600">
            Also sold by the {product.packs.map((k) => `${k.name} (${naira(k.price)})`).join(', ')}.
          </p>
        )}

        <a href={whatsappLink(shop.whatsapp, message)} target="_blank" rel="noopener noreferrer" className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98]">
          <WhatsAppIcon /> Order on WhatsApp
        </a>
      </div>
    </div>
  );
}

// What a customer sees when the business shares its link. No sign-in.
export default function PublicShopPage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let alive = true;
    getPublicShop(slug)
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (d.shop && d.shop.name) document.title = `${d.shop.name} · Online shop`;
      })
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [slug]);

  const categories = useMemo(() => [...new Set((data ? data.products : []).map((p) => p.category).filter(Boolean))].sort(), [data]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ? data.products : []).filter(
      (p) => (!category || p.category === category) && (!q || `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q))
    );
  }, [data, query, category]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6">
        <div className="max-w-sm text-center">
          <p className="text-lg font-semibold text-gray-900">This shop is not available</p>
          <p className="mt-2 text-sm text-gray-600">{error}</p>
        </div>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="min-h-screen bg-gray-50">
        <LoadingState label="Opening the shop…" />
      </main>
    );
  }

  const { shop } = data;
  const hello = `Hello ${shop.name}, I saw your shop on LogBase and I would like to ask about your products.`;

  return (
    <main className="min-h-screen bg-gray-50 pb-24">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-5 sm:px-6">
          {shop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb(shop.logoUrl, 200)} alt="" className="h-14 w-14 shrink-0 rounded-2xl border border-gray-200 object-cover" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-white">{shop.name.charAt(0).toUpperCase()}</span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold text-gray-900">{shop.name}</h1>
            {shop.about && <p className="text-sm text-gray-600">{shop.about}</p>}
            {shop.address && <p className="mt-0.5 truncate text-xs text-gray-500">{shop.address}</p>}
          </div>
          <a href={whatsappLink(shop.whatsapp, hello)} target="_blank" rel="noopener noreferrer" className="hidden shrink-0 items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white sm:flex">
            <WhatsAppIcon /> Chat on WhatsApp
          </a>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" className="h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-sm text-gray-900 placeholder:text-gray-400" />
        {categories.length > 1 && (
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {['', ...categories].map((c) => (
              <button
                key={c || 'all'}
                type="button"
                onClick={() => setCategory(c)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition ${category === c ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-gray-300 bg-white text-gray-700'}`}
              >
                {c || 'All'}
              </button>
            ))}
          </div>
        )}

        {shown.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-500">{data.products.length === 0 ? 'No products here yet. Check back soon.' : 'No product matches your search.'}</p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((p) => {
              const message = `Hello ${shop.name}, I would like to order ${p.name} for ${naira(p.price)}. Is it available?`;
              return (
                <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                  <button type="button" onClick={() => setOpen(p)} className="text-left">
                    <div className="relative aspect-square bg-gray-100">
                      {p.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb(p.images[0])} alt={p.name} loading="lazy" className={`h-full w-full object-cover ${p.inStock ? '' : 'opacity-50'}`} />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-gray-400">No photo</div>
                      )}
                      <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium ${p.inStock ? 'bg-green-600 text-white' : 'bg-gray-800 text-white'}`}>{p.inStock ? 'In stock' : 'Sold out'}</span>
                    </div>
                    <div className="px-3 pt-3">
                      <p className="line-clamp-2 text-sm font-medium text-gray-900">{p.name}</p>
                      <p className="mt-1 text-base font-bold text-gray-900">{priceText(p)}</p>
                    </div>
                  </button>
                  <div className="mt-auto p-3">
                    <a href={whatsappLink(shop.whatsapp, message)} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white transition active:scale-95 sm:text-sm">
                      <WhatsAppIcon /> Order
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <footer className="mx-auto mt-10 max-w-5xl px-4 text-center text-xs text-gray-500 sm:px-6">
        Powered by{' '}
        <a href="https://mylogbase.com" className="font-semibold text-primary hover:underline">
          LogBase
        </a>
        {' · '}
        <a href="https://mylogbase.com/signup" className="hover:underline">
          Get your own free online shop
        </a>
      </footer>

      <a href={whatsappLink(shop.whatsapp, hello)} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-green-600 text-white shadow-lg sm:hidden">
        <WhatsAppIcon />
      </a>

      {open && <ProductSheet product={open} shop={shop} onClose={() => setOpen(null)} />}
    </main>
  );
}
