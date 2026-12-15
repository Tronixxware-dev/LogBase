'use client';

import { useId } from 'react';
import Link from 'next/link';
import BrandInput from '@/components/BrandInput';
import { Suggestions, useHints } from '@/components/HintLists';
import CategoryPicker from '@/components/CategoryPicker';
import { useUser } from '@/components/UserProvider';
import { useShops } from '@/lib/shops';
import TrackingFields from '@/components/TrackingFields';
import ShowOnlineField from '@/components/ShowOnlineField';
import PacksEditor from '@/components/PacksEditor';
import { Field, inputClass } from '@/components/ui';

// The product's own fields (name, category, prices, stock, reorder level).
// The cost price is only shown to the owner.
// It only shows the inputs; the product page owns the values and the Save button.
//
// form:        { name, sku, barcode, description, brand, category, costPrice, sellingPrice, quantity, reorderThreshold, tracksSerials, warrantyMonths }
// onChange:    called with (fieldName, newValue)
// hasVariants: true when stock is tracked per colour / size
// totalStock:  total shown for products with colours / sizes
export default function ProductEditForm({ form, onChange, hasVariants, totalStock, productId }) {
  const { isOwner } = useUser();
  const { multiple } = useShops();
  const { hints } = useHints();
  const nameListId = useId();

  function handle(e) {
    onChange(e.target.name, e.target.value);
  }

  // with several stores each store's count is changed with Adjust stock: a shortcut that opens it for this product
  const adjustLink =
    multiple && productId ? (
      <Link
        href={`/dashboard/adjust-stock?product=${productId}&type=count`}
        className="mt-2 inline-flex items-center rounded-lg border border-primary px-3 py-1.5 text-sm font-medium text-primary transition active:scale-95"
      >
        Change stock for this store
      </Link>
    ) : null;

  return (
    <div className="space-y-4">
      <Field label="Product name">
        <input name="name" value={form.name} onChange={handle} required list={nameListId} autoComplete="off" className={inputClass} placeholder={hints.namePlaceholder} />
        <Suggestions id={nameListId} options={hints.nameOptions} />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Brand (optional)">
          <BrandInput value={form.brand || ''} onChange={(brand) => onChange('brand', brand)} />
        </Field>
        <Field label="Category">
          <CategoryPicker value={form.category} onChange={(category) => onChange('category', category)} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="SKU (optional)">
          <input name="sku" value={form.sku} onChange={handle} className={inputClass} placeholder={hints.skuPlaceholder} />
        </Field>
        <Field label="Barcode (optional)" hint="The number printed under the product's barcode (not the IMEI).">
          <input name="barcode" value={form.barcode || ''} onChange={handle} maxLength={60} className={inputClass} />
        </Field>
      </div>

      <Field label="Description (optional)">
        <textarea name="description" value={form.description || ''} onChange={handle} rows={3} maxLength={1000} className={inputClass} />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {isOwner && (
          <Field label="Cost price (₦)">
            <input
              type="number"
              name="costPrice"
              value={form.costPrice}
              onChange={handle}
              required
              min="0"
              className={inputClass}
            />
          </Field>
        )}
        <Field label="Selling price (₦)">
          <input
            type="number"
            name="sellingPrice"
            value={form.sellingPrice}
            onChange={handle}
            required
            min="0"
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {hasVariants ? (
          <Field label={multiple ? 'In stock here' : 'In stock'} hint="Add up from the colours / sizes below.">
            <input value={totalStock} disabled className={`${inputClass} bg-gray-50`} />
            {adjustLink}
          </Field>
        ) : (
          <Field
            label={multiple ? 'In stock here' : 'In stock'}
            hint={`${multiple ? 'What this store holds. To correct the count, use Adjust stock.' : 'Only change this to correct a counting mistake.'}${
              (form.packRows || []).length > 0 ? ' Counted in single pieces here; to count in cartons or bags use Adjust stock.' : ''
            }`}
          >
            <input
              type="number"
              name="quantity"
              value={form.quantity}
              onChange={handle}
              min="0"
              disabled={multiple}
              className={`${inputClass}${multiple ? ' bg-gray-50' : ''}`}
            />
            {adjustLink}
          </Field>
        )}
        <Field label="Reorder alert at">
          <input
            type="number"
            name="reorderThreshold"
            value={form.reorderThreshold}
            onChange={handle}
            min="0"
            className={inputClass}
          />
        </Field>
      </div>

      {!hasVariants && !form.tracksSerials && (
      <PacksEditor
        enabled={Boolean(form.sellsPacks)}
        onEnabled={(v) => onChange('sellsPacks', v)}
        rows={form.packRows || []}
        onRows={(rows) => onChange('packRows', rows)}
        baseUnit={form.baseUnit || 'piece'}
        onBaseUnit={(v) => onChange('baseUnit', v)}
        sellingPrice={form.sellingPrice}
      />
      )}

      <TrackingFields form={form} onChange={onChange} />

      <ShowOnlineField form={form} onChange={onChange} />
    </div>
  );
}
