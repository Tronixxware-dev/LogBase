'use client';

import { inputClass } from '@/components/ui';
import { newPackRow, pluralOf } from '@/lib/packs';

const MAX_PACKS = 4;

// For wholesalers: "I also sell this by the carton / bag / dozen". Stock is still counted in single pieces.
// rows: [{ key, name, unitsPerPack, price }]  onRows: called with the new rows
// baseUnit / onBaseUnit: what a single one is called (piece, bottle, sachet...)
export default function PacksEditor({ enabled, onEnabled, rows, onRows, baseUnit, onBaseUnit, sellingPrice }) {
  function update(key, field, value) {
    onRows(rows.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  }
  const unit = (baseUnit || 'piece').trim() || 'piece';

  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            onEnabled(e.target.checked);
            if (e.target.checked && rows.length === 0) onRows([newPackRow({ name: 'Carton' })]);
          }}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium">Also sell by the carton, bag or dozen</span>
          <span className="block text-xs text-gray-400">
            For wholesale. Your stock is still counted in single {pluralOf(unit)}. Each pack sells at its own price.
          </span>
        </span>
      </label>

      {enabled && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">A single one is called</label>
            <input
              type="text"
              value={baseUnit}
              onChange={(e) => onBaseUnit(e.target.value)}
              maxLength={20}
              className={`${inputClass} max-w-[10rem]`}
              placeholder="piece"
            />
          </div>

          {rows.map((row) => {
            const size = Number(row.unitsPerPack);
            const price = Number(row.price);
            const each = size >= 2 && price > 0 ? price / size : 0;
            return (
              <div key={row.key} className="rounded-lg bg-gray-50 p-3">
                <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_6rem_8rem_auto]">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="mb-1 block text-xs text-gray-500">Pack name</label>
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => update(row.key, 'name', e.target.value)}
                      maxLength={30}
                      className={inputClass}
                      placeholder="Carton, Bag, Dozen"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">{pluralOf(unit)} in one</label>
                    <input
                      type="number"
                      min="2"
                      step="1"
                      value={row.unitsPerPack}
                      onChange={(e) => update(row.key, 'unitsPerPack', e.target.value)}
                      className={inputClass}
                      placeholder="12"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Price of one (₦)</label>
                    <input
                      type="number"
                      min="0"
                      value={row.price}
                      onChange={(e) => update(row.key, 'price', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onRows(rows.filter((r) => r.key !== row.key))}
                    aria-label="Remove pack"
                    className="h-9 w-8 justify-self-end rounded-full text-gray-400 hover:bg-gray-100 hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
                {each > 0 && (
                  <p className="mt-2 text-xs text-gray-500">
                    That is ₦{each.toLocaleString('en-NG', { maximumFractionDigits: 2 })} per {unit}
                    {Number(sellingPrice) > 0 && each < Number(sellingPrice) ? ' (cheaper than the single price, the wholesale discount)' : ''}.
                  </p>
                )}
              </div>
            );
          })}

          {rows.length < MAX_PACKS && (
            <button type="button" onClick={() => onRows([...rows, newPackRow()])} className="text-sm text-primary hover:text-primary-dark">
              + Add another pack size
            </button>
          )}
        </div>
      )}
    </div>
  );
}
