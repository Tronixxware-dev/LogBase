// Stock count mode: walk the shelves, scan or search each item and say how many there are. The count is kept on this phone
// (one per store) until it is finished, so closing the app or losing the connection never loses it.

const KEY = 'logbase_stock_count';

const keyFor = (shopId) => (shopId ? `${KEY}#${shopId}` : KEY);

export function rowKey(productId, variantId) {
  return `${productId}:${variantId || ''}`;
}

export function loadCount(shopId) {
  try {
    const raw = localStorage.getItem(keyFor(shopId));
    const data = raw ? JSON.parse(raw) : null;
    return data && Array.isArray(data.rows) ? data : { startedAt: null, rows: [] };
  } catch {
    return { startedAt: null, rows: [] };
  }
}

export function saveCount(shopId, count) {
  try {
    localStorage.setItem(keyFor(shopId), JSON.stringify(count));
  } catch {
    // storage refused: the count still works until the page is closed
  }
}

export function clearCount(shopId) {
  try {
    localStorage.removeItem(keyFor(shopId));
  } catch {
    // nothing to clear
  }
}

const norm = (v) => String(v || '').trim().toLowerCase();

// The product (and colour / size) a scanned or typed code belongs to.
// Returns { product, variant } (variant may be null), { product, needsVariant: true } when the code is the product's own
// but it has colours / sizes to choose from, or null when nothing matches.
export function findByCode(products, code) {
  const wanted = norm(code);
  if (!wanted) return null;
  for (const p of products) {
    for (const v of p.variants || []) {
      if (norm(v.sku) === wanted) return { product: p, variant: v };
    }
  }
  for (const p of products) {
    if (norm(p.barcode) === wanted || norm(p.sku) === wanted) {
      return (p.variants || []).length > 0 ? { product: p, needsVariant: true } : { product: p, variant: null };
    }
  }
  return null;
}

export function searchProducts(products, text, limit = 8) {
  const q = norm(text);
  if (!q) return [];
  return products
    .filter((p) => norm(p.name).includes(q) || norm(p.brand).includes(q) || norm(p.sku).includes(q) || norm(p.barcode).includes(q))
    .slice(0, limit);
}

// what the system holds right now for a row
export function systemQuantity(products, row) {
  const p = products.find((x) => x._id === row.productId);
  if (!p) return null;
  if (row.variantId) {
    const v = (p.variants || []).find((x) => x._id === row.variantId);
    return v ? Number(v.quantity) || 0 : null;
  }
  return Number(p.quantity) || 0;
}

export function unitCost(products, row) {
  const p = products.find((x) => x._id === row.productId);
  if (!p) return 0;
  if (row.variantId) {
    const v = (p.variants || []).find((x) => x._id === row.variantId);
    if (v && v.costPrice !== undefined && v.costPrice !== null) return Number(v.costPrice) || 0;
  }
  return Number(p.costPrice) || 0;
}
