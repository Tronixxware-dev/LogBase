'use client';

import { inputClass } from '@/components/ui';
import { pluralOf, piecesFor, unitWord } from '@/lib/packs';

// A quantity box that can also be filled in cartons / bags: for products sold in packs, a small list next to the number
// says what is being counted. The parent keeps `value` (what was typed) and `unit` ('' = single pieces, or a pack name)
// and turns them into pieces with piecesFor() when it saves.
export default function PackQuantity({ packs, baseUnit, value, unit, onChange, min = '0', required = false, disabled = false }) {
  const list = packs || [];
  const chosen = list.some((p) => p.name === unit) ? unit : '';
  const pieces = piecesFor(value, chosen, list);
  return (
    <div>
      <div className="flex gap-2">
        <input
          type="number"
          min={min}
          step={chosen ? '1' : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value, chosen)}
          disabled={disabled}
          required={required}
          className={inputClass}
        />
        {list.length > 0 && (
          <select
            value={chosen}
            onChange={(e) => onChange(value, e.target.value)}
            disabled={disabled}
            className={`${inputClass} max-w-[9rem]`}
            aria-label="Count in"
          >
            <option value="">{unitWord(baseUnit, 2)}</option>
            {list.map((p) => (
              <option key={p.name} value={p.name}>
                {pluralOf(p.name.toLowerCase())}
              </option>
            ))}
          </select>
        )}
      </div>
      {chosen && Number(value) > 0 && (
        <p className="mt-1 text-xs text-gray-500">
          = {pieces} {unitWord(baseUnit, pieces)}
        </p>
      )}
    </div>
  );
}
