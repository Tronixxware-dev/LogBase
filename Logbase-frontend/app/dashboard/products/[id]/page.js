'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  addVariant,
  deleteProduct,
  deleteProductImage,
  deleteVariant,
  getProduct,
  updateProduct,
  updateVariant,
  uploadProductImages,
} from '@/lib/api';
import { useUser } from '@/components/UserProvider';
import { confirmPin } from '@/lib/pinGuard';
import { useShops } from '@/lib/shops';
import { forShop } from '@/lib/shopStorage';
import PageHeader from '@/components/PageHeader';
import ProductEditForm from '@/components/ProductEditForm';
import { packRowsFrom, packsPayload } from '@/lib/packs';
import ProductPhotosEditor from '@/components/ProductPhotosEditor';
import ProductSerials from '@/components/ProductSerials';
import VariantsManager from '@/components/VariantsManager';
import { newVariantRow } from '@/components/VariantsEditor';
import { ErrorBanner, LoadingState, cardClass, primaryButtonClass } from '@/components/ui';

function formFromProduct(p) {
  return {
    name: p.name || '',
    sku: p.sku || '',
    barcode: p.barcode || '',
    description: p.description || '',
    brand: p.brand || '',
    category: p.category || '',
    costPrice: p.costPrice ?? '',
    sellingPrice: p.sellingPrice ?? '',
    quantity: p.quantity ?? 0,
    reorderThreshold: p.reorderThreshold ?? 0,
    tracksSerials: Boolean(p.tracksSerials),
    warrantyMonths: p.warrantyMonths ?? 0,
    showOnline: Boolean(p.showOnline),
    sellsPacks: (p.packs || []).length > 0,
    baseUnit: p.baseUnit || 'piece',
    packRows: packRowsFrom(p.packs),
  };
}

// the packs the form would save, as text, to tell whether they changed
function packsKey(sells, rows) {
  const made = sells ? packsPayload(rows) : { packs: [] };
  return JSON.stringify(made.packs || made.error);
}

function rowsFromProduct(p) {
  return (p.variants || []).map((v) => ({
    id: v._id,
    color: v.color || '',
    size: v.size || '',
    quantity: String(v.quantity),
    sku: v.sku || '',
    sellingPrice: v.sellingPrice ?? '',
    costPrice: v.costPrice ?? '',
    removed: false,
  }));
}

export default function ProductDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { isOwner } = useUser(); // cost prices are for the owner only
  // with several stores, the stock shown is this store's own and is changed with Adjust stock, not here
  const { multiple, scopeReady } = useShops();

  const [product, setProduct] = useState(null); // what is saved on the server
  const [form, setForm] = useState(null); // edits to the product's own fields
  const [rows, setRows] = useState([]); // edits to existing colours / sizes
  const [newRows, setNewRows] = useState([]); // colours / sizes added but not saved yet
  const [removedIds, setRemovedIds] = useState([]); // saved photos marked for removal
  const [photoFiles, setPhotoFiles] = useState([]); // new photos waiting to be uploaded
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const applyProduct = useCallback((raw) => {
    const p = multiple ? forShop([raw])[0] : raw;
    setProduct(p);
    setForm(formFromProduct(p));
    setRows(rowsFromProduct(p));
    setNewRows([]);
    setRemovedIds([]);
    setPhotoFiles([]);
  }, [multiple]);

  const load = useCallback(() => {
    return getProduct(id)
      .then((data) => applyProduct(data.product))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, applyProduct]);

  useEffect(() => {
    if (scopeReady) load();
  }, [load, scopeReady]);

  /* ---------------- what has changed ---------------- */

  const hasVariants = (product?.variants || []).length > 0;

  const detailsChanged =
    product &&
    form &&
    (form.name.trim() !== product.name ||
      (form.sku || '') !== (product.sku || '') ||
      (form.barcode || '').trim() !== (product.barcode || '') ||
      (form.description || '').trim() !== (product.description || '') ||
      (form.brand || '').trim() !== (product.brand || '') ||
      (form.category || '') !== (product.category || '') ||
      (isOwner && Number(form.costPrice) !== product.costPrice) ||
      Number(form.sellingPrice) !== product.sellingPrice ||
      Number(form.reorderThreshold || 0) !== (product.reorderThreshold || 0) ||
      Boolean(form.tracksSerials) !== Boolean(product.tracksSerials) ||
      Number(form.warrantyMonths || 0) !== (product.warrantyMonths || 0) ||
      Boolean(form.showOnline) !== Boolean(product.showOnline) ||
      packsKey(form.sellsPacks, form.packRows) !== JSON.stringify((product.packs || []).map((x) => ({ name: x.name, unitsPerPack: x.unitsPerPack, price: x.price }))) ||
      (form.sellsPacks && (form.baseUnit || 'piece').trim() !== (product.baseUnit || 'piece')) ||
      (!hasVariants && Number(form.quantity || 0) !== product.quantity));

  const removedRows = rows.filter((r) => r.removed);
  const changedRows = rows.filter((r) => {
    if (r.removed) return false;
    const v = product.variants.find((x) => x._id === r.id);
    return (
      v &&
      (r.color.trim() !== (v.color || '') ||
        r.size.trim() !== (v.size || '') ||
        (r.sku || '').trim() !== (v.sku || '') ||
        String(r.sellingPrice ?? '') !== String(v.sellingPrice ?? '') ||
        (isOwner && String(r.costPrice ?? '') !== String(v.costPrice ?? '')) ||
        Number(r.quantity) !== v.quantity)
    );
  });
  const addedRows = newRows.filter((r) => r.color.trim() || r.size.trim());

  const photosChanged = removedIds.length > 0 || photoFiles.length > 0;

  const dirty =
    Boolean(detailsChanged) ||
    removedRows.length > 0 ||
    changedRows.length > 0 ||
    addedRows.length > 0 ||
    photosChanged;

  /* ---------------- editing ---------------- */

  function touch() {
    setSaved(false);
  }

  function handleFieldChange(field, value) {
    touch();
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleRowChange(rowId, field, value) {
    touch();
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)));
  }

  function handleRowRemove(rowId, removed) {
    touch();
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, removed } : r)));
  }

  function handleNewChange(key, field, value) {
    touch();
    setNewRows((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  }

  function handleDiscard() {
    setError('');
    applyProduct(product);
  }

  /* ---------------- saving ---------------- */

  async function handleSave() {
    setError('');

    if (!form.name.trim()) {
      setError('Product name is required');
      return;
    }
    if ((isOwner && form.costPrice === '') || form.sellingPrice === '') {
      setError(isOwner ? 'Enter the cost price and the selling price' : 'Enter the selling price');
      return;
    }
    for (const r of changedRows) {
      if (!r.color.trim() && !r.size.trim()) {
        setError('Every colour / size needs a colour or a size');
        return;
      }
      if (r.quantity === '' || Number(r.quantity) < 0) {
        setError('Enter a stock number of 0 or more for every colour / size');
        return;
      }
    }
    for (const r of addedRows) {
      if (r.quantity !== '' && Number(r.quantity) < 0) {
        setError('Enter a stock number of 0 or more for every colour / size');
        return;
      }
    }
    for (const r of [...changedRows, ...addedRows]) {
      if ((r.sellingPrice ?? '') !== '' && Number(r.sellingPrice) < 0) {
        setError('A price cannot be below 0');
        return;
      }
      if (isOwner && (r.costPrice ?? '') !== '' && Number(r.costPrice) < 0) {
        setError('A price cannot be below 0');
        return;
      }
    }

    let packList = [];
    if (form.sellsPacks) {
      const made = packsPayload(form.packRows);
      if (made.error) {
        setError(made.error);
        return;
      }
      packList = made.packs;
    }

    // a new price is a sensitive change: the store app asks for the PIN first
    if (product && (Number(form.sellingPrice) !== Number(product.sellingPrice) || (isOwner && Number(form.costPrice) !== Number(product.costPrice)))) {
      if (!(await confirmPin('change the price of this product'))) return;
    }

    setSaving(true);
    let anySaved = false; // did at least one step reach the server?
    try {
      let latest = null;

      // 1. the product's own fields
      if (detailsChanged) {
        const payload = {
          name: form.name.trim(),
          sku: form.sku,
          barcode: (form.barcode || '').trim(),
          description: (form.description || '').trim(),
          brand: form.brand,
          category: form.category,
          sellingPrice: Number(form.sellingPrice),
          reorderThreshold: Number(form.reorderThreshold || 0),
          tracksSerials: Boolean(form.tracksSerials),
          warrantyMonths: Number(form.warrantyMonths || 0),
          showOnline: Boolean(form.showOnline),
          packs: packList,
          baseUnit: form.sellsPacks ? (form.baseUnit || '').trim() || 'piece' : product.baseUnit || 'piece',
        };
        if (isOwner) payload.costPrice = Number(form.costPrice);
        if (!hasVariants && !multiple) payload.quantity = Number(form.quantity || 0);
        latest = (await updateProduct(id, payload)).product;
        anySaved = true;
      }

      // 2. removed colours / sizes, then edited ones, then new ones
      for (const r of removedRows) {
        latest = (await deleteVariant(id, r.id)).product;
        anySaved = true;
      }
      for (const r of changedRows) {
        latest = (
          await updateVariant(id, r.id, {
            color: r.color,
            size: r.size,
            sku: (r.sku || '').trim(),
            // an emptied price box goes back to the product's own price
            sellingPrice: (r.sellingPrice ?? '') === '' ? '' : Number(r.sellingPrice),
            ...(isOwner ? { costPrice: (r.costPrice ?? '') === '' ? '' : Number(r.costPrice) } : {}),
            ...(multiple ? {} : { quantity: Number(r.quantity) }),
          })
        ).product;
        anySaved = true;
      }
      for (const r of addedRows) {
        const payload = { color: r.color, size: r.size };
        if ((r.sku || '').trim()) payload.sku = r.sku.trim();
        if ((r.sellingPrice ?? '') !== '') payload.sellingPrice = Number(r.sellingPrice);
        if (isOwner && (r.costPrice ?? '') !== '') payload.costPrice = Number(r.costPrice);
        if (r.quantity !== '' && !multiple) payload.quantity = Number(r.quantity);
        latest = (await addVariant(id, payload)).product;
        anySaved = true;
      }

      // 3. photos: removed ones first (frees room), then the new ones
      for (const publicId of removedIds) {
        latest = (await deleteProductImage(id, publicId)).product;
        anySaved = true;
      }
      if (photoFiles.length > 0) {
        latest = (await uploadProductImages(id, photoFiles)).product;
        anySaved = true;
      }

      if (latest) applyProduct(latest);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      if (anySaved) {
        // some steps were saved already, so show what is really saved now
        setError(`${err.message} — some of your changes were saved; the page now shows what is saved.`);
        await load();
      } else {
        setError(err.message); // nothing was saved: keep what you typed so you can fix it
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const ok = window.confirm(
      `Delete "${product.name}"? It will be removed from your products list. Past sales and purchases are kept.`
    );
    if (!ok) return;
    if (!(await confirmPin(`delete ${product.name}`))) return;

    setError('');
    setDeleting(true);
    try {
      await deleteProduct(id);
      router.push('/dashboard/products');
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  /* ---------------- page ---------------- */

  if (loading) return <LoadingState />;
  if (!product) {
    return (
      <>
        <PageHeader title="Product not found" backHref="/dashboard/products" backLabel="Back to products" />
        <ErrorBanner message={error} />
      </>
    );
  }

  const totalStock =
    rows.filter((r) => !r.removed).reduce((sum, r) => sum + (Number(r.quantity) || 0), 0) +
    newRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={product.name}
        subtitle={[product.brand, product.sku ? `SKU: ${product.sku}` : ''].filter(Boolean).join(' · ') || undefined}
        backHref="/dashboard/products"
        backLabel="Back to products"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/dashboard/labels?product=${product._id}`} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Print label
            </Link>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || saving}
              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />

      <div className={`${cardClass} mb-6 p-6`}>
        <h2 className="mb-4 text-lg font-medium text-gray-900">Details</h2>
        <ProductEditForm
          form={form}
          onChange={handleFieldChange}
          hasVariants={hasVariants}
          totalStock={totalStock}
          productId={id}
        />
      </div>

      <div className={`${cardClass} mb-6 p-6`}>
        <h2 className="mb-4 text-lg font-medium text-gray-900">Colours &amp; sizes</h2>
        <VariantsManager
          rows={rows}
          newRows={newRows}
          onRowChange={handleRowChange}
          onRowRemove={handleRowRemove}
          onNewChange={handleNewChange}
          onNewRemove={(key) => setNewRows((prev) => prev.filter((r) => r.key !== key))}
          stockLocked={multiple}
          onAddRow={() => {
            touch();
            setNewRows((prev) => [...prev, newVariantRow()]);
          }}
        />
      </div>

      {product.tracksSerials && (
        <ProductSerials product={product} refreshKey={product.updatedAt} />
      )}

      <div className={`${cardClass} p-6`}>
        <h2 className="mb-4 text-lg font-medium text-gray-900">Photo gallery</h2>
        <ProductPhotosEditor
          images={product.images || []}
          removedIds={removedIds}
          onToggleRemove={(publicId) => {
            touch();
            setRemovedIds((prev) =>
              prev.includes(publicId) ? prev.filter((x) => x !== publicId) : [...prev, publicId]
            );
          }}
          files={photoFiles}
          onFilesChange={(files) => {
            touch();
            setPhotoFiles(files);
          }}
          disabled={saving}
        />
      </div>

      {/* One Save button for everything on this page */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !dirty}
          className={`${primaryButtonClass} px-6 py-2.5`}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {dirty && !saving && (
          <button
            type="button"
            onClick={handleDiscard}
            className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-600 hover:text-gray-900"
          >
            Discard changes
          </button>
        )}
        <span className="text-sm text-gray-500" aria-live="polite">
          {saved ? 'All changes saved ✓' : dirty ? 'You have unsaved changes' : ''}
        </span>
      </div>
    </div>
  );
}
