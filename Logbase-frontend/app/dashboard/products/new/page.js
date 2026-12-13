'use client';

import { notifySuccess } from '@/lib/feedback';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createProduct, uploadProductImages } from '@/lib/api';
import { useUser } from '@/components/UserProvider';
import PageHeader from '@/components/PageHeader';
import PhotosPicker from '@/components/PhotosPicker';
import BrandInput from '@/components/BrandInput';
import CategoryPicker from '@/components/CategoryPicker';
import TrackingFields from '@/components/TrackingFields';
import ShowOnlineField from '@/components/ShowOnlineField';
import SerialsInput from '@/components/SerialsInput';
import VariantsEditor, { newVariantRow } from '@/components/VariantsEditor';
import PacksEditor from '@/components/PacksEditor';
import PackQuantity from '@/components/PackQuantity';
import { packsPayload, piecesFor, usablePacks } from '@/lib/packs';
import { Suggestions, useHints } from '@/components/HintLists';
import { brandForName } from '@/lib/productHints';
import { ErrorBanner, Field, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

export default function NewProductPage() {
  const router = useRouter();
  const { isOwner, can } = useUser(); // only the owner sets the cost price
  const canSell = can('recordSales');
  const goSale = useRef(false); // true when the person pressed "Save and record a sale"
  const { type, hints } = useHints();
  const nameListId = useId();
  const [form, setForm] = useState({
    name: '',
    sku: '',
    brand: '',
    category: '',
    costPrice: '',
    sellingPrice: '',
    quantity: '',
    reorderThreshold: '',
    tracksSerials: false,
    warrantyMonths: '',
    showOnline: false,
  });
  const [fromShop, setFromShop] = useState(false); // opened from the online shop settings: the product starts switched on there
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('online') === '1') {
        setFromShop(true);
        setForm((f) => ({ ...f, showOnline: true }));
      }
    } catch {
      // no address to read: the switch stays off
    }
  }, []);
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState([]);
  const [sellsPacks, setSellsPacks] = useState(false); // also sold by the carton / bag (wholesale)
  const [packRows, setPackRows] = useState([]);
  const [baseUnit, setBaseUnit] = useState('piece');
  const [qtyUnit, setQtyUnit] = useState(''); // what the starting quantity is counted in: '' = single pieces, or a pack name
  const stockPacks = sellsPacks && !hasVariants && !form.tracksSerials ? usablePacks(packRows) : [];
  const startPieces = piecesFor(form.quantity, qtyUnit, stockPacks);
  const [serials, setSerials] = useState([]); // IMEI / serial numbers of the opening stock (a product without colours / sizes)
  const [variantSerials, setVariantSerials] = useState({}); // the same, per colour / size row (by the row's key)
  const [photos, setPhotos] = useState([]);
  const [savedProductId, setSavedProductId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // Picking a model from the suggestions also fills in its brand (iPhone 15 -> Apple), unless a brand is already typed.
  function handleNameChange(e) {
    const name = e.target.value;
    setForm((prev) => {
      const brand = !prev.brand.trim() ? brandForName(type, name) : '';
      return { ...prev, name, ...(brand ? { brand } : {}) };
    });
  }

  function toggleVariants(checked) {
    setHasVariants(checked);
    if (checked && variants.length === 0) setVariants([newVariantRow()]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    let variantPayload = [];
    if (hasVariants) {
      const filled = variants.filter((v) => v.color.trim() || v.size.trim());
      if (filled.length === 0) {
        setError('Add at least one colour or size, or switch the option off.');
        return;
      }
      variantPayload = filled.map((v) => ({
        color: v.color,
        size: v.size,
        quantity: Number(v.quantity || 0),
        ...(form.tracksSerials && (variantSerials[v.key] || []).length > 0 ? { serials: variantSerials[v.key] } : {}),
      }));
      for (const v of variantPayload) {
        if (v.serials && v.serials.length > v.quantity) {
          setError(`${[v.color, v.size].filter(Boolean).join(' / ')}: you entered ${v.serials.length} IMEI / serial numbers but only ${v.quantity} piece${v.quantity === 1 ? '' : 's'}. Raise the quantity or remove some numbers.`);
          return;
        }
      }
    } else if (form.tracksSerials && serials.length > Number(form.quantity || 0)) {
      setError(`You entered ${serials.length} IMEI / serial numbers but the starting quantity is ${Number(form.quantity || 0)}. Raise the quantity or remove some numbers.`);
      return;
    }

    let packList = [];
    if (sellsPacks) {
      const made = packsPayload(packRows);
      if (made.error) {
        setError(made.error);
        return;
      }
      packList = made.packs;
    }

    setSaving(true);
    try {
      const data = await createProduct({
        name: form.name,
        sku: form.sku,
        brand: form.brand,
        category: form.category,
        ...(isOwner ? { costPrice: Number(form.costPrice) } : {}),
        sellingPrice: Number(form.sellingPrice),
        reorderThreshold: Number(form.reorderThreshold || 0),
        tracksSerials: Boolean(form.tracksSerials),
        warrantyMonths: Number(form.warrantyMonths || 0),
        showOnline: Boolean(form.showOnline),
        ...(sellsPacks && !hasVariants && !form.tracksSerials && packList.length > 0 ? { packs: packList, baseUnit: baseUnit.trim() || 'piece' } : {}),
        ...(hasVariants
          ? { variants: variantPayload }
          : { quantity: startPieces, ...(form.tracksSerials && serials.length > 0 ? { serials } : {}) }),
      });
      const productId = data.product._id;

      // The product is saved. Now attach the photos (if any).
      if (photos.length > 0) {
        setSavedProductId(productId);
        try {
          await uploadProductImages(productId, photos);
        } catch (uploadErr) {
          setError(`The product was saved, but the photos could not be uploaded: ${uploadErr.message}`);
          return;
        }
      }
      notifySuccess('Product added', form.name.trim() || 'Your product is saved');
      router.push(goSale.current ? `/dashboard/sales/new?product=${productId}` : fromShop ? '/dashboard/settings/online-shop' : '/dashboard/products');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader
        title="Add a product"
        subtitle="Add the details and photos, then save."
        backHref="/dashboard/products"
        backLabel="Back to products"
      />

      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className={`${cardClass} space-y-5 p-6`}>
        <Field label="Product name" hint={hints.nameHint || undefined}>
          <input
            name="name"
            value={form.name}
            onChange={handleNameChange}
            required
            list={nameListId}
            autoComplete="off"
            className={inputClass}
            placeholder={hints.namePlaceholder}
          />
          <Suggestions id={nameListId} options={hints.nameOptions} />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Brand (optional)">
            <BrandInput value={form.brand} onChange={(brand) => setForm((prev) => ({ ...prev, brand }))} />
          </Field>
          <Field label="Category">
            <CategoryPicker value={form.category} onChange={(category) => setForm({ ...form, category })} />
          </Field>
        </div>

        <Field label="SKU (optional)">
          <input
            name="sku"
            value={form.sku}
            onChange={handleChange}
            className={inputClass}
            placeholder={hints.skuPlaceholder}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isOwner && (
            <Field label="Cost price (₦)">
              <input
                type="number"
                name="costPrice"
                value={form.costPrice}
                onChange={handleChange}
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
              onChange={handleChange}
              required
              min="0"
              className={inputClass}
            />
          </Field>
        </div>

        <div className="rounded-lg border border-gray-200 p-4">
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={hasVariants}
              onChange={(e) => toggleVariants(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="font-medium">{hints.variantTitle}</span>
              <span className="block text-xs text-gray-400">{hints.variantHint}</span>
            </span>
          </label>

          {hasVariants && (
            <div className="mt-4">
              <VariantsEditor rows={variants} onChange={setVariants} />
            </div>
          )}
        </div>

        {!hasVariants && !form.tracksSerials && (
        <PacksEditor
          enabled={sellsPacks}
          onEnabled={setSellsPacks}
          rows={packRows}
          onRows={setPackRows}
          baseUnit={baseUnit}
          onBaseUnit={setBaseUnit}
          sellingPrice={form.sellingPrice}
        />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!hasVariants && (
            <Field label="Starting quantity" hint={stockPacks.length > 0 ? 'Count it in cartons or bags if that is how you bought it.' : undefined}>
              <PackQuantity
                packs={stockPacks}
                baseUnit={baseUnit}
                value={form.quantity}
                unit={qtyUnit}
                onChange={(value, unit) => {
                  setForm((prev) => ({ ...prev, quantity: value }));
                  setQtyUnit(unit);
                }}
              />
            </Field>
          )}
          <Field label="Reorder alert at" hint="You'll see a low-stock flag at or below this number.">
            <input
              type="number"
              name="reorderThreshold"
              value={form.reorderThreshold}
              onChange={handleChange}
              min="0"
              className={inputClass}
            />
          </Field>
        </div>

        <TrackingFields form={form} onChange={(name, value) => setForm((prev) => ({ ...prev, [name]: value }))} />

        <ShowOnlineField form={form} onChange={(name, value) => setForm((prev) => ({ ...prev, [name]: value }))} />

        {form.tracksSerials && (
          <div className="rounded-lg border border-gray-200 p-4">
            <p className="text-sm font-medium text-gray-900">IMEI / serial numbers of the stock you are adding (optional)</p>
            <p className="mb-3 mt-0.5 text-xs text-gray-500">
              Add the numbers now for as many pieces as you like, up to the quantity. You can add or correct the rest later from the product page, and every purchase can bring its own numbers.
            </p>
            {hasVariants ? (
              <div className="space-y-4">
                {variants
                  .filter((v) => v.color.trim() || v.size.trim())
                  .map((v) => (
                    <div key={v.key}>
                      <p className="mb-1 text-xs font-medium text-gray-700">
                        {[v.color, v.size].filter(Boolean).join(' / ')} ({Number(v.quantity || 0)} piece{Number(v.quantity || 0) === 1 ? '' : 's'})
                      </p>
                      <SerialsInput
                        value={variantSerials[v.key] || []}
                        onChange={(list) => setVariantSerials((prev) => ({ ...prev, [v.key]: list }))}
                        label={`IMEI / serial numbers for ${[v.color, v.size].filter(Boolean).join(' / ')}`}
                        disabled={saving}
                      />
                    </div>
                  ))}
                {variants.every((v) => !v.color.trim() && !v.size.trim()) && (
                  <p className="text-xs text-gray-400">Fill in a colour or size above, and its box for numbers appears here.</p>
                )}
              </div>
            ) : (
              <SerialsInput value={serials} onChange={setSerials} disabled={saving} />
            )}
          </div>
        )}

        <Field label="Product photos" hint="Take or choose several pictures. The first one becomes the cover photo.">
          <PhotosPicker
            files={photos}
            onChange={setPhotos}
            max={6}
            disabled={saving || Boolean(savedProductId)}
          />
        </Field>

        <button
          type="submit"
          onClick={() => { goSale.current = false; }}
          disabled={saving || Boolean(savedProductId)}
          className={`${primaryButtonClass} w-full py-2.5`}
        >
          {saving && !goSale.current ? 'Saving…' : 'Save product'}
        </button>

        {canSell && (
          <button
            type="submit"
            onClick={() => { goSale.current = true; }}
            disabled={saving || Boolean(savedProductId)}
            className={`${secondaryButtonClass} w-full py-2.5`}
          >
            {saving && goSale.current ? 'Saving…' : 'Save and record a sale'}
          </button>
        )}

        {savedProductId && (
          <p className="text-center text-sm text-gray-600">
            This product is already saved.{' '}
            <Link
              href={`/dashboard/products/${savedProductId}`}
              className="font-medium text-primary hover:underline"
            >
              Open it to add the photos again
            </Link>
          </p>
        )}
      </form>
    </div>
  );
}
