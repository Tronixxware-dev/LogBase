'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { askTronixx, createProduct, listCategories, uploadProductImages } from '@/lib/api';
import { useUser } from '@/components/UserProvider';
import PageHeader from '@/components/PageHeader';
import TronixxDraftCard from '@/components/TronixxDraftCard';
import { Icon } from '@/components/Icons';
import { dataUrlToFile, shrinkImage, speechSupported, startListening } from '@/lib/tronixx';
import { notifySuccess } from '@/lib/feedback';
import { inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

const MAX_PHOTOS = 4;
const EXAMPLES = [
  'Add 20 pieces of Tecno Spark 10 at 95k, I bought them at 80k',
  'Ankara shirt in red and blue, sizes M and L, 5 each, sell at 12,000',
  'Peak milk tin, 50 pieces, 1,800 each, a carton is 24 for 40k',
];

let counter = 0;
const nextId = () => `t${Date.now().toString(36)}${(counter += 1)}`;

const text = (v) => (v === undefined || v === null ? '' : String(v));

// What the server sent, as form fields the person can edit
function draftFromApi(raw) {
  return {
    id: nextId(),
    name: text(raw.name),
    brand: text(raw.brand),
    category: text(raw.category),
    sku: text(raw.sku),
    description: text(raw.description),
    sellingPrice: text(raw.sellingPrice),
    costPrice: text(raw.costPrice),
    quantity: text(raw.quantity),
    tracksSerials: Boolean(raw.tracksSerials),
    warrantyMonths: text(raw.warrantyMonths),
    baseUnit: text(raw.baseUnit),
    variants: (raw.variants || []).map((v) => ({ color: text(v.color), size: text(v.size), quantity: text(v.quantity) })),
    packs: (raw.packs || []).map((p) => ({ name: text(p.name), unitsPerPack: p.unitsPerPack, price: p.price })),
    notes: text(raw.notes),
    duplicateOf: text(raw.duplicateOf),
    status: 'idle',
    error: '',
    removed: false,
  };
}

const num = (v) => Number(String(v).replace(/,/g, '').trim());

function problemWith(d) {
  if (!d.name.trim()) return 'Give this product a name.';
  const price = String(d.sellingPrice).trim();
  if (!price || !Number.isFinite(num(price)) || num(price) < 0) return 'Add the selling price.';
  return '';
}

function payloadOf(d, isOwner) {
  const hasVariants = d.variants.some((v) => v.color.trim() || v.size.trim());
  const keepsPacks = !hasVariants && !d.tracksSerials && d.packs.length > 0;
  return {
    name: d.name.trim(),
    sku: d.sku,
    brand: d.brand,
    category: d.category,
    ...(d.description ? { description: d.description } : {}),
    ...(isOwner ? { costPrice: d.costPrice.trim() ? num(d.costPrice) : 0 } : {}),
    sellingPrice: num(d.sellingPrice),
    tracksSerials: Boolean(d.tracksSerials),
    warrantyMonths: d.warrantyMonths.trim() ? num(d.warrantyMonths) : 0,
    ...(keepsPacks ? { packs: d.packs, baseUnit: d.baseUnit || 'piece' } : d.baseUnit && !hasVariants ? { baseUnit: d.baseUnit } : {}),
    ...(hasVariants
      ? { variants: d.variants.filter((v) => v.color.trim() || v.size.trim()).map((v) => ({ color: v.color, size: v.size, quantity: v.quantity.trim() ? num(v.quantity) : 0 })) }
      : { quantity: d.quantity.trim() ? num(d.quantity) : 0 }),
  };
}

// The earlier part of the chat, as plain text for Tronixx to remember (what he drafted is summarised in a line)
function historyOf(messages) {
  return messages
    .filter((m) => m.role === 'user' || m.text)
    .slice(-8)
    .map((m) => {
      if (m.role === 'user') return { role: 'user', text: m.text || '(sent a photo)' };
      const drafted = (m.drafts || []).filter((d) => !d.removed);
      const summary = drafted.length ? ` [Drafts shown: ${drafted.map((d) => `${d.name}${d.sellingPrice ? ` at ${d.sellingPrice}` : ''}${d.quantity ? `, qty ${d.quantity}` : ''}`).join('; ')}]` : '';
      return { role: 'assistant', text: `${m.text}${summary}` };
    })
    .filter((m) => m.text);
}

function TronixxAvatar() {
  return (
    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black text-white">
      <Icon name="sparkle" className="h-4 w-4" />
    </span>
  );
}

function MicIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}

function PhotoIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

export default function TronixxPage() {
  const { isOwner, can } = useUser();
  const allowed = can('manageProducts');
  const listId = useId();
  const [categories, setCategories] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [photos, setPhotos] = useState([]); // pictures waiting to be sent (data URLs)
  const [busy, setBusy] = useState(false);
  const [savingGroup, setSavingGroup] = useState('');
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const stopRef = useRef(null);
  const baseRef = useRef('');
  const endRef = useRef(null);
  const fileRef = useRef(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    setCanSpeak(speechSupported());
    listCategories()
      .then((data) => setCategories((data.categories || []).map((c) => c.name)))
      .catch(() => {});
    return () => {
      if (stopRef.current) stopRef.current();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0 && endRef.current) endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const stopListening = useCallback(() => {
    if (stopRef.current) stopRef.current();
    stopRef.current = null;
    setListening(false);
  }, []);

  function toggleListening() {
    if (listening) {
      stopListening();
      return;
    }
    setError('');
    baseRef.current = input.trim() ? `${input.trim()} ` : '';
    setListening(true);
    stopRef.current = startListening({
      onText: (heard) => setInput(`${baseRef.current}${heard}`),
      onEnd: () => {
        stopRef.current = null;
        setListening(false);
      },
      onError: (message) => setError(message),
    });
  }

  async function addPhotos(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setError('');
    try {
      const room = MAX_PHOTOS - photos.length;
      const shrunk = await Promise.all(files.slice(0, Math.max(0, room)).map((f) => shrinkImage(f)));
      setPhotos((prev) => [...prev, ...shrunk].slice(0, MAX_PHOTOS));
      if (files.length > room) setError(`You can send up to ${MAX_PHOTOS} photos at a time.`);
    } catch (err) {
      setError(err.message || 'That picture could not be opened.');
    }
  }

  function patchDraft(messageId, draftId, patch) {
    setMessages((prev) => prev.map((m) => (m.id !== messageId ? m : { ...m, drafts: m.drafts.map((d) => (d.id === draftId ? { ...d, ...patch, ...(patch.status ? {} : { status: d.status === 'error' ? 'idle' : d.status, error: '' }) } : d)) })));
  }

  async function send(preset) {
    const message = (typeof preset === 'string' ? preset : input).trim();
    if (busy || (!message && photos.length === 0)) return;
    stopListening();
    const sentPhotos = photos;
    const history = historyOf(messages);
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text: message, photos: sentPhotos }]);
    setInput('');
    setPhotos([]);
    setError('');
    setBusy(true);
    try {
      const data = await askTronixx({ message, images: sentPhotos, history });
      const drafts = (data.products || []).map(draftFromApi);
      setMessages((prev) => [...prev, { id: nextId(), role: 'tronixx', text: data.reply || '', drafts, photo: drafts.length === 1 && sentPhotos.length > 0 ? sentPhotos[0] : null, usePhoto: true }]);
    } catch (err) {
      setError(err.message || 'Tronixx could not answer. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup(msg) {
    setSavingGroup(msg.id);
    setError('');
    let added = 0;
    let failed = 0;
    for (const d of msg.drafts) {
      if (d.removed || d.status === 'saved') continue;
      const problem = problemWith(d);
      if (problem) {
        patchDraft(msg.id, d.id, { status: 'error', error: problem });
        failed += 1;
        continue;
      }
      patchDraft(msg.id, d.id, { status: 'saving', error: '' });
      try {
        const data = await createProduct(payloadOf(d, isOwner));
        let photoNote = '';
        if (msg.photo && msg.usePhoto && msg.drafts.filter((x) => !x.removed).length === 1) {
          try {
            await uploadProductImages(data.product._id, [await dataUrlToFile(msg.photo)]);
          } catch {
            photoNote = 'The product was added, but the photo could not be saved with it. You can add it from the product page.';
          }
        }
        patchDraft(msg.id, d.id, { status: 'saved', error: '', photoNote });
        added += 1;
      } catch (err) {
        patchDraft(msg.id, d.id, { status: 'error', error: err.message || 'This product could not be added.' });
        failed += 1;
      }
    }
    setSavingGroup('');
    if (added > 0) {
      notifySuccess(added === 1 ? 'Product added' : 'Products added', `${added} ${added === 1 ? 'product is' : 'products are'} now in your stock`);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: 'tronixx',
          text: failed > 0 ? `${added} added. ${failed} still need${failed === 1 ? 's' : ''} your attention: check the red card${failed === 1 ? '' : 's'} above.` : `Done! ${added} ${added === 1 ? 'product is' : 'products are'} now in your stock. Send me more whenever you are ready.`,
          done: true,
        },
      ]);
    }
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Tronixx" subtitle="Your helper for adding products." backHref="/dashboard" backLabel="Back" />
        <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-600 shadow-sm">You need the &ldquo;Manage products&rdquo; permission to add products with Tronixx. Ask the administrator.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Tronixx" subtitle="Tell me what to add. I'll prepare it and you confirm." backHref="/dashboard/products" backLabel="Back to products" />

      <datalist id={listId}>
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <div className="space-y-4 pb-4">
        <div className="flex gap-2.5">
          <TronixxAvatar />
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-gray-100 px-3.5 py-2.5 text-sm text-gray-800">
            <p>Hi, I&rsquo;m Tronixx. Tell me what you want to add, type it, say it, or send a photo of the item or your price list. I&rsquo;ll prepare it and nothing is saved until you tap Add.</p>
            <div className="mt-2.5 flex flex-col gap-1.5">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => setInput(ex)} className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-left text-xs text-gray-600 transition hover:border-gray-400 active:scale-[0.99]">
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </div>

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-black px-3.5 py-2.5 text-sm text-white">
                {m.photos && m.photos.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {m.photos.map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={p} alt="Your photo" className="h-20 w-20 rounded-lg object-cover" />
                    ))}
                  </div>
                )}
                {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex gap-2.5">
              <TronixxAvatar />
              <div className="min-w-0 max-w-full flex-1 space-y-3">
                {m.text && <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-gray-100 px-3.5 py-2.5 text-sm text-gray-800">{m.text}</div>}
                {m.done && (
                  <Link href="/dashboard/products" className="inline-block text-xs font-medium text-primary underline-offset-2 hover:underline">
                    See my products
                  </Link>
                )}
                {m.drafts && m.drafts.filter((d) => !d.removed).length > 0 && (
                  <>
                    {m.drafts
                      .filter((d) => !d.removed)
                      .map((d) => (
                        <TronixxDraftCard
                          key={d.id}
                          draft={d}
                          listId={listId}
                          canCost={isOwner}
                          locked={Boolean(savingGroup)}
                          onChange={(patch) => patchDraft(m.id, d.id, patch)}
                          onRemove={() => patchDraft(m.id, d.id, { removed: true, status: 'idle' })}
                        />
                      ))}
                    {m.photo && m.drafts.filter((d) => !d.removed).length === 1 && m.drafts.some((d) => !d.removed && d.status !== 'saved') && (
                      <label className="flex items-center gap-2 text-xs text-gray-600">
                        <input type="checkbox" checked={m.usePhoto} onChange={(e) => setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, usePhoto: e.target.checked } : x)))} className="h-4 w-4 rounded border-gray-300" />
                        Also save my photo as this product&rsquo;s picture
                      </label>
                    )}
                    {m.drafts.some((d) => !d.removed && d.status !== 'saved') && (
                      <button type="button" onClick={() => saveGroup(m)} disabled={Boolean(savingGroup)} className={`${primaryButtonClass} w-full !bg-black`}>
                        {savingGroup === m.id ? 'Adding…' : `Add ${m.drafts.filter((d) => !d.removed && d.status !== 'saved').length === 1 ? 'this product' : `all ${m.drafts.filter((d) => !d.removed && d.status !== 'saved').length} products`}`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        )}

        {busy && (
          <div className="flex gap-2.5">
            <TronixxAvatar />
            <div className="rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-3 text-sm text-gray-500">
              <span className="inline-flex gap-1" aria-label="Tronixx is thinking">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:240ms]" />
              </span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-lg lg:bottom-4">
        {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        {listening && <p className="mb-2 px-1 text-xs font-medium text-red-600">Listening… speak now, tap the microphone to stop.</p>}
        {photos.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="Photo to send" className="h-16 w-16 rounded-lg object-cover" />
                <button type="button" onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} aria-label="Remove photo" className="absolute -right-1.5 -top-1.5 rounded-full bg-black p-0.5 text-white">
                  <Icon name="close" className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
          <button type="button" onClick={() => cameraRef.current && cameraRef.current.click()} disabled={busy || photos.length >= MAX_PHOTOS} aria-label="Take a photo" className="shrink-0 rounded-xl p-2.5 text-gray-600 transition hover:bg-gray-100 disabled:opacity-40">
            <PhotoIcon />
          </button>
          <button type="button" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy || photos.length >= MAX_PHOTOS} aria-label="Choose photos from your gallery" className="shrink-0 rounded-xl p-2.5 text-gray-600 transition hover:bg-gray-100 disabled:opacity-40">
            <Icon name="upload" className="h-5 w-5" />
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder="e.g. Add 10 Samsung A15 at 180k, bought at 160k"
            className={`${inputClass} max-h-32 min-h-[44px] flex-1 resize-none !py-2.5`}
          />
          {canSpeak && (
            <button type="button" onClick={toggleListening} disabled={busy} aria-label={listening ? 'Stop listening' : 'Speak to Tronixx'} className={`shrink-0 rounded-xl p-2.5 transition disabled:opacity-40 ${listening ? 'bg-red-100 text-red-600' : 'text-gray-600 hover:bg-gray-100'}`}>
              <MicIcon />
            </button>
          )}
          <button type="button" onClick={() => send()} disabled={busy || (!input.trim() && photos.length === 0)} aria-label="Send" className="shrink-0 rounded-xl bg-black p-2.5 text-white transition active:scale-95 disabled:opacity-40">
            <Icon name="send" className="h-5 w-5" />
          </button>
        </div>
        {!canSpeak && <p className="mt-1.5 px-1 text-[11px] text-gray-400">To speak, tap the microphone on your keyboard and talk.</p>}
      </div>
    </div>
  );
}
