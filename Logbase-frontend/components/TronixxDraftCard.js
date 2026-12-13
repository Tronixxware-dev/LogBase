'use client';

import { inputClass } from '@/components/ui';
import { Icon } from '@/components/Icons';

// One product Tronixx prepared. Everything can be changed before the person confirms.
// draft: the form state made by draftFromApi (see app/dashboard/tronixx/page.js)
export default function TronixxDraftCard({ draft, listId, canCost, locked, onChange, onRemove }) {
  const saved = draft.status === 'saved';
  const disabled = locked || saved || draft.status === 'saving';
  const missingPrice = !saved && draft.sellingPrice.trim() === '';
  const missingName = !saved && !draft.name.trim();
  const hasVariants = draft.variants.length > 0;

  function setVariant(index, patch) {
    onChange({ variants: draft.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)) });
  }

  const label = 'mb-1 block text-[11px] font-medium text-gray-500';
  const small = `${inputClass} !py-2 !px-3`;

  return (
    <div className={`rounded-2xl border bg-white p-3.5 shadow-xs ${saved ? 'border-green-300 bg-green-50/40' : draft.status === 'error' ? 'border-red-300' : 'border-gray-200'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <label className={label}>Product name</label>
          <input
            value={draft.name}
            disabled={disabled}
            onChange={(e) => onChange({ name: e.target.value })}
            className={`${small} font-medium ${missingName ? '!border-red-400' : ''}`}
            placeholder="Product name"
          />
        </div>
        {saved ? (
          <span className="mt-6 inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">
            <Icon name="check" className="h-3.5 w-3.5" /> Added
          </span>
        ) : (
          <button
            type="button"
            onClick={onRemove}
            disabled={draft.status === 'saving' || locked}
            aria-label="Remove this product"
            className="mt-6 rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        )}
      </div>

      {draft.duplicateOf && !saved && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          You already have a product called &ldquo;{draft.duplicateOf}&rdquo;. Change this name, or remove this card.
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label className={label}>Selling price</label>
          <input
            inputMode="decimal"
            value={draft.sellingPrice}
            disabled={disabled}
            onChange={(e) => onChange({ sellingPrice: e.target.value })}
            className={`${small} ${missingPrice ? '!border-amber-400' : ''}`}
            placeholder="Add the price"
          />
        </div>
        {canCost ? (
          <div>
            <label className={label}>Cost price (what you paid)</label>
            <input inputMode="decimal" value={draft.costPrice} disabled={disabled} onChange={(e) => onChange({ costPrice: e.target.value })} className={small} placeholder="Optional" />
          </div>
        ) : (
          <div />
        )}
        {!hasVariants && (
          <div>
            <label className={label}>How many in stock</label>
            <input inputMode="numeric" value={draft.quantity} disabled={disabled} onChange={(e) => onChange({ quantity: e.target.value })} className={small} placeholder="0" />
          </div>
        )}
        <div>
          <label className={label}>Brand</label>
          <input value={draft.brand} disabled={disabled} onChange={(e) => onChange({ brand: e.target.value })} className={small} placeholder="Optional" />
        </div>
        <div className={hasVariants ? '' : 'col-span-2'}>
          <label className={label}>Category</label>
          <input list={listId} value={draft.category} disabled={disabled} onChange={(e) => onChange({ category: e.target.value })} className={small} placeholder="Optional" />
        </div>
      </div>

      {hasVariants && (
        <div className="mt-3">
          <p className={label}>Colours / sizes and how many of each</p>
          <div className="space-y-2">
            {draft.variants.map((v, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={v.color} disabled={disabled} onChange={(e) => setVariant(i, { color: e.target.value })} className={`${small} min-w-0 flex-1`} placeholder="Colour" />
                <input value={v.size} disabled={disabled} onChange={(e) => setVariant(i, { size: e.target.value })} className={`${small} min-w-0 flex-1`} placeholder="Size" />
                <input inputMode="numeric" value={v.quantity} disabled={disabled} onChange={(e) => setVariant(i, { quantity: e.target.value })} className={`${small} w-16 shrink-0`} placeholder="Qty" />
                {!disabled && (
                  <button type="button" onClick={() => onChange({ variants: draft.variants.filter((_, j) => j !== i) })} aria-label="Remove this option" className="shrink-0 rounded-lg p-1.5 text-gray-400 hover:text-gray-700">
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {draft.packs.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {draft.packs.map((p, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700">
              {p.name}: {p.unitsPerPack} {draft.baseUnit || 'pieces'} at {Number(p.price).toLocaleString()}
              {!disabled && (
                <button type="button" onClick={() => onChange({ packs: draft.packs.filter((_, j) => j !== i) })} aria-label={`Remove ${p.name}`} className="text-gray-400 hover:text-gray-700">
                  <Icon name="close" className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {!saved && (
        <label className="mt-3 flex items-center gap-2 text-xs text-gray-600">
          <input type="checkbox" checked={draft.tracksSerials} disabled={disabled} onChange={(e) => onChange({ tracksSerials: e.target.checked })} className="h-4 w-4 rounded border-gray-300" />
          Record each one by IMEI / serial number (phones, laptops)
        </label>
      )}

      {draft.notes && !saved && <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">{draft.notes}</p>}
      {draft.status === 'error' && draft.error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{draft.error}</p>}
      {draft.photoNote && <p className="mt-2 text-xs text-amber-700">{draft.photoNote}</p>}
    </div>
  );
}
