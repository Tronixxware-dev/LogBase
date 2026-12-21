'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { importProducts, scanNotebook } from '@/lib/api';
import { shrinkImage } from '@/lib/tronixx';
import PageHeader from '@/components/PageHeader';
import { Icon } from '@/components/Icons';
import { notifySuccess } from '@/lib/feedback';
import { ErrorBanner, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

// Scan notebook: photograph the pages of an old handwritten stock book and LogBase turns every line into a product.
// Nothing is saved until the owner has checked the table and taps "Add". Saving uses the normal import, so a product
// that is already in stock is skipped and the plan's stock limit is respected.

const MAX_PAGES = 6;
const CHUNK = 100;

let counter = 0;
const nextId = () => `n${Date.now().toString(36)}${(counter += 1)}`;

const text = (v) => (v === undefined || v === null ? '' : String(v));
const num = (v) => Number(String(v).replace(/[₦,\s]/g, ''));
const nameKey = (v) => String(v).replace(/\s+/g, ' ').trim().toLowerCase();

// What the server sent, as form fields the owner can edit. A name that is already in stock, or that appears on an
// earlier page too, starts unticked.
function rowsFromApi(list) {
  const seen = new Set();
  return list.map((raw) => {
    const key = nameKey(raw.name);
    const repeat = seen.has(key);
    seen.add(key);
    return {
      id: nextId(),
      include: !raw.duplicateOf && !repeat,
      name: text(raw.name),
      brand: text(raw.brand),
      category: text(raw.category),
      sellingPrice: text(raw.sellingPrice),
      costPrice: text(raw.costPrice),
      quantity: text(raw.quantity),
      raw: text(raw.raw),
      note: text(raw.note),
      unclear: Boolean(raw.unclear),
      page: raw.page || 1,
      duplicateOf: text(raw.duplicateOf),
      repeat,
    };
  });
}

function problemWith(r) {
  if (!r.name.trim()) return 'Give this product a name.';
  const price = text(r.sellingPrice).trim();
  if (!price || !Number.isFinite(num(price)) || num(price) < 0) return 'Add the selling price.';
  const cost = text(r.costPrice).trim();
  if (cost && (!Number.isFinite(num(cost)) || num(cost) < 0)) return 'The cost price is not a valid amount.';
  const qty = text(r.quantity).trim();
  if (qty && (!Number.isInteger(num(qty)) || num(qty) < 0)) return 'The quantity must be a whole number.';
  return '';
}

function warningWith(r) {
  const cost = text(r.costPrice).trim();
  const price = text(r.sellingPrice).trim();
  if (cost && price && Number.isFinite(num(cost)) && Number.isFinite(num(price)) && num(cost) > num(price)) {
    return 'The cost is higher than the selling price. Is that right?';
  }
  return '';
}

function toImportRow(r, line) {
  const row = { line, name: r.name.trim(), sellingPrice: num(r.sellingPrice) };
  if (text(r.costPrice).trim()) row.costPrice = num(r.costPrice);
  if (text(r.quantity).trim()) row.quantity = num(r.quantity);
  if (r.category.trim()) row.category = r.category.trim();
  if (r.brand.trim()) row.brand = r.brand.trim();
  return row;
}

const smallLabel = 'mb-1 block text-xs font-medium text-gray-500';

export default function ScanNotebookPage() {
  const cameraRef = useRef(null);
  const fileRef = useRef(null);
  const [phase, setPhase] = useState('pick'); // pick | reading | review | saving | done
  const [photos, setPhotos] = useState([]);
  const [rows, setRows] = useState([]);
  const [failedPages, setFailedPages] = useState([]);
  const [onlyCheck, setOnlyCheck] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);

  async function addPhotos(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setError('');
    const room = MAX_PAGES - photos.length;
    try {
      // handwriting needs a sharper picture than a product photo
      const shrunk = await Promise.all(files.slice(0, Math.max(0, room)).map((f) => shrinkImage(f, 2000, 0.85)));
      setPhotos((prev) => [...prev, ...shrunk]);
      if (files.length > room) setError(`You can scan up to ${MAX_PAGES} pages at a time. Add the rest afterwards.`);
    } catch (err) {
      setError(err.message || 'That picture could not be opened. Try another one.');
    }
  }

  async function read() {
    if (photos.length === 0) return;
    setError('');
    setPhase('reading');
    try {
      const data = await scanNotebook(photos);
      const list = rowsFromApi(data.rows || []);
      setFailedPages(data.failedPages || []);
      if (list.length === 0) {
        setPhase('pick');
        setError('I could not find any product lines on these pages. Try again with the page flat, in good light, and close enough to read the writing.');
        return;
      }
      setRows(list);
      setOnlyCheck(false);
      setPhase('review');
    } catch (err) {
      setPhase('pick');
      setError(err.message || 'Could not read the notebook. Please try again.');
    }
  }

  function change(id, patch) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  const included = rows.filter((r) => r.include);
  const broken = included.filter((r) => problemWith(r));
  const toCheck = rows.filter((r) => r.unclear || warningWith(r) || problemWith(r)).length;
  const shown = onlyCheck ? rows.filter((r) => r.unclear || warningWith(r) || problemWith(r)) : rows;

  async function save() {
    if (included.length === 0 || broken.length > 0) return;
    setError('');
    setPhase('saving');
    setProgress(0);
    const send = rows.map((r, i) => ({ r, line: i + 1 })).filter((x) => x.r.include).map((x) => toImportRow(x.r, x.line));
    const names = new Map(rows.map((r, i) => [i + 1, r.name.trim()]));
    let created = 0;
    const skipped = [];
    let stopped = '';
    try {
      for (let i = 0; i < send.length; i += CHUNK) {
        const chunk = send.slice(i, i + CHUNK);
        const answer = await importProducts(chunk);
        created += answer.created || 0;
        skipped.push(...(answer.skipped || []).map((s) => ({ ...s, name: s.name || names.get(s.line) || '' })));
        setProgress(Math.min(send.length, i + chunk.length));
      }
    } catch (err) {
      stopped = err.message || 'Saving stopped part-way.';
    }
    setResult({ created, skipped, stopped });
    setPhase('done');
    if (created > 0) notifySuccess(`${created} product${created === 1 ? '' : 's'} added`);
  }

  function startAgain() {
    setPhotos([]);
    setRows([]);
    setResult(null);
    setFailedPages([]);
    setError('');
    setPhase('pick');
  }

  /* ------------------------------ pick pages ------------------------------ */
  if (phase === 'pick' || phase === 'reading') {
    const busy = phase === 'reading';
    return (
      <>
        <PageHeader
          title="Scan notebook"
          subtitle="Photograph the pages of your old stock book. LogBase reads every line and gets the products ready for you to check."
          backHref="/dashboard/products"
          backLabel="Back to products"
        />
        <ErrorBanner message={error} />
        <div className={`${cardClass} mb-4 p-5`}>
          <h2 className="text-base font-semibold text-gray-900">For the best result</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-600">
            <li>One page per photo, held flat, in good light, with no shadow across the writing.</li>
            <li>Get close enough that every line can be read, and keep the whole page in the picture.</li>
            <li>Names, prices and quantities in columns work best. You can add up to {MAX_PAGES} pages at a time.</li>
          </ul>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className="flex flex-wrap gap-2">
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
            <button type="button" className={secondaryButtonClass} disabled={busy || photos.length >= MAX_PAGES} onClick={() => cameraRef.current && cameraRef.current.click()}>
              <Icon name="scan" className="h-4 w-4" /> Take a photo
            </button>
            <button type="button" className={secondaryButtonClass} disabled={busy || photos.length >= MAX_PAGES} onClick={() => fileRef.current && fileRef.current.click()}>
              <Icon name="upload" className="h-4 w-4" /> Choose from gallery
            </button>
          </div>

          {photos.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {photos.map((p, i) => (
                <div key={p.slice(-24) + i} className="relative overflow-hidden rounded-lg border border-gray-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt={`Page ${i + 1}`} className="aspect-[3/4] w-full object-cover" />
                  <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-xs text-white">Page {i + 1}</span>
                  {!busy && (
                    <button type="button" aria-label={`Remove page ${i + 1}`} onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white">
                      <Icon name="close" className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="mt-5">
            <button type="button" className={primaryButtonClass} disabled={busy || photos.length === 0} onClick={read}>
              {busy ? 'Reading your notebook…' : `Read ${photos.length || ''} ${photos.length === 1 ? 'page' : 'pages'}`.replace('  ', ' ')}
            </button>
            {busy && <p className="mt-2 text-sm text-gray-500">This can take up to a minute. Please keep this page open.</p>}
          </div>
        </div>
      </>
    );
  }

  /* -------------------------------- all done -------------------------------- */
  if (phase === 'done' && result) {
    return (
      <>
        <PageHeader title="Scan notebook" subtitle="Here is what happened." />
        {result.stopped && <ErrorBanner message={`Saving stopped part-way: ${result.stopped}`} />}
        <div className={`${cardClass} p-5`}>
          <p className="text-lg font-semibold text-gray-900">
            {result.created} product{result.created === 1 ? '' : 's'} added
            {result.skipped.length > 0 && <span className="font-normal text-gray-500"> · {result.skipped.length} skipped</span>}
          </p>
          {result.skipped.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-sm text-gray-600">
              {result.skipped.map((s, i) => (
                <li key={`${s.line}-${i}`}>
                  <span className="font-medium text-gray-800">{s.name || `Line ${s.line}`}</span>: {s.reason}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/dashboard/products" className={primaryButtonClass}>See my products</Link>
            <button type="button" className={secondaryButtonClass} onClick={startAgain}>Scan more pages</button>
          </div>
        </div>
      </>
    );
  }

  /* ------------------------------ check the table ------------------------------ */
  const saving = phase === 'saving';
  return (
    <>
      <PageHeader
        title="Check what I read"
        subtitle="Handwriting is easy to misread, so look through each line, fix anything wrong and untick what you do not want. Nothing is added until you tap Add."
        backHref="/dashboard/products"
        backLabel="Back to products"
      />
      <ErrorBanner message={error} />
      {failedPages.length > 0 && (
        <ErrorBanner message={`I could not read page ${failedPages.join(', ')}. Scan ${failedPages.length === 1 ? 'it' : 'them'} again afterwards.`} />
      )}

      <div className={`${cardClass} mb-4 flex flex-wrap items-center justify-between gap-3 p-4`}>
        <p className="text-sm text-gray-700">
          <span className="font-semibold text-gray-900">{rows.length}</span> line{rows.length === 1 ? '' : 's'} found
          {toCheck > 0 && <> · <span className="font-semibold text-amber-700">{toCheck}</span> to check</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {toCheck > 0 && (
            <button type="button" className={secondaryButtonClass} onClick={() => setOnlyCheck((v) => !v)}>
              {onlyCheck ? 'Show all lines' : 'Show only lines to check'}
            </button>
          )}
          <button type="button" className={secondaryButtonClass} onClick={() => setRows((prev) => prev.map((r) => ({ ...r, include: !r.duplicateOf && !r.repeat })))}>
            Reset ticks
          </button>
          <button type="button" className={secondaryButtonClass} onClick={() => setRows((prev) => prev.map((r) => ({ ...r, include: false })))}>
            Untick all
          </button>
        </div>
      </div>

      <div className="space-y-3 pb-28">
        {shown.map((r) => {
          const problem = r.include ? problemWith(r) : '';
          const warning = r.include ? warningWith(r) : '';
          return (
            <div key={r.id} className={`rounded-xl border p-3 ${r.include ? (problem ? 'border-red-300 bg-red-50/40' : 'border-gray-200 bg-white') : 'border-gray-200 bg-gray-50 opacity-75'}`}>
              <div className="flex items-start gap-3">
                <input type="checkbox" checked={r.include} onChange={(e) => change(r.id, { include: e.target.checked })} aria-label={`Add ${r.name || 'this line'}`} className="mt-3 h-4 w-4 shrink-0 rounded border-gray-300" />
                <div className="min-w-0 flex-1">
                  <input value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} placeholder="Product name" className={inputClass} />
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className={smallLabel}>Selling price (₦)</label>
                      <input inputMode="decimal" value={r.sellingPrice} onChange={(e) => change(r.id, { sellingPrice: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className={smallLabel}>Cost price (₦)</label>
                      <input inputMode="decimal" value={r.costPrice} onChange={(e) => change(r.id, { costPrice: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className={smallLabel}>In stock</label>
                      <input inputMode="numeric" value={r.quantity} onChange={(e) => change(r.id, { quantity: e.target.value })} className={inputClass} />
                    </div>
                    <div>
                      <label className={smallLabel}>Category</label>
                      <input value={r.category} onChange={(e) => change(r.id, { category: e.target.value })} className={inputClass} />
                    </div>
                  </div>
                  {r.raw && <p className="mt-1.5 text-xs text-gray-400">Notebook says: “{r.raw}” (page {r.page})</p>}
                  <div className="mt-1.5 space-y-1 text-xs">
                    {r.unclear && <p className="font-medium text-amber-700">Check this line{r.note ? `: ${r.note}` : '.'}</p>}
                    {r.duplicateOf && <p className="text-gray-500">Already in your stock as “{r.duplicateOf}”, so it is unticked.</p>}
                    {r.repeat && <p className="text-gray-500">This name is on an earlier line too, so it is unticked.</p>}
                    {warning && <p className="font-medium text-amber-700">{warning}</p>}
                    {problem && <p className="font-medium text-red-600">{problem}</p>}
                  </div>
                </div>
                <button type="button" aria-label="Remove this line" onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))} className="shrink-0 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-3 z-10">
        <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg`}>
          <p className="text-sm text-gray-700">
            {saving
              ? `Adding… ${progress} of ${included.length}`
              : broken.length > 0
                ? `${broken.length} ticked line${broken.length === 1 ? '' : 's'} need${broken.length === 1 ? 's' : ''} fixing first`
                : `${included.length} product${included.length === 1 ? '' : 's'} ticked`}
          </p>
          <div className="flex gap-2">
            <button type="button" className={secondaryButtonClass} disabled={saving} onClick={startAgain}>Start again</button>
            <button type="button" className={primaryButtonClass} disabled={saving || included.length === 0 || broken.length > 0} onClick={save}>
              {saving ? 'Adding…' : `Add ${included.length} product${included.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
