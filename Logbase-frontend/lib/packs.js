// Selling in packs (cartons, bags, dozens...). Stock is always counted in the product's base unit (pieces);
// a pack is "this many pieces for this price". The server does the arithmetic; these helpers only build and show things.

let counter = 0;

export function newPackRow(values = {}) {
  counter += 1;
  return { key: `p${counter}`, name: '', unitsPerPack: '', price: '', ...values };
}

// The packs a product already has -> rows for the editor
export function packRowsFrom(packs) {
  return (packs || []).map((p) => newPackRow({ name: p.name, unitsPerPack: String(p.unitsPerPack), price: String(p.price) }));
}

// Rows -> what the server wants. Empty rows are skipped. Returns { packs } or { error }.
export function packsPayload(rows) {
  const filled = (rows || []).filter((r) => r.name.trim() || String(r.unitsPerPack).trim() || String(r.price).trim());
  const packs = [];
  for (const [i, r] of filled.entries()) {
    const name = r.name.trim();
    const size = Number(r.unitsPerPack);
    const price = Number(r.price);
    if (!name) return { error: `Pack ${i + 1}: give it a name, like Carton or Bag.` };
    if (!Number.isInteger(size) || size < 2) return { error: `${name}: say how many pieces are in one (a whole number, 2 or more).` };
    if (r.price === '' || !Number.isFinite(price) || price < 0) return { error: `${name}: enter the price of one ${name.toLowerCase()}.` };
    packs.push({ name, unitsPerPack: size, price });
  }
  return { packs };
}

export function unitWord(baseUnit, count) {
  const word = (baseUnit || 'piece').trim() || 'piece';
  return Number(count) === 1 ? word : pluralOf(word);
}

export function pluralOf(word) {
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

// "2 cartons" / "1 bag"
export function packCount(name, count) {
  return `${count} ${Number(count) === 1 ? name.toLowerCase() : pluralOf(name.toLowerCase())}`;
}

// A stock count shown as packs too: 125 -> "125 pieces (10 cartons + 5 pieces)". Uses the product's biggest pack.
export function stockInPacks(product, quantity) {
  const packs = (product && product.packs) || [];
  const q = Number(quantity) || 0;
  if (packs.length === 0 || q <= 0) return '';
  const big = packs.reduce((a, b) => (b.unitsPerPack > a.unitsPerPack ? b : a));
  const whole = Math.floor(q / big.unitsPerPack);
  const rest = q - whole * big.unitsPerPack;
  if (whole === 0) return '';
  const base = (product.baseUnit || 'piece').toLowerCase();
  return `${packCount(big.name, whole)}${rest > 0 ? ` + ${rest} ${unitWord(base, rest)}` : ''}`;
}

// How a sale line was sold, e.g. "2 cartons (24 pieces)". Empty for a line sold by the piece, or one that was partly returned
// (then the quantity left no longer matches the packs that were sold).
export function soldAsText(line, baseUnit) {
  if (!line || !line.packName || !line.packSize || !line.packQuantity) return '';
  if (Number(line.quantity) !== Number(line.packQuantity) * Number(line.packSize)) return '';
  return `${packCount(line.packName, line.packQuantity)} (${line.quantity} ${unitWord(baseUnit, line.quantity)})`;
}

// The pieces in `value` of a unit: unit '' means single pieces, otherwise the name of one of the product's packs.
export function piecesFor(value, unit, packs) {
  const n = Number(value) || 0;
  if (!unit) return n;
  const pack = (packs || []).find((p) => p.name === unit);
  return pack ? n * Number(pack.unitsPerPack) : n;
}

// The packs a half-filled form already describes (a name and a size of 2 or more), shaped like a product's packs
export function usablePacks(rows) {
  return (rows || [])
    .filter((r) => r.name.trim() && Number.isInteger(Number(r.unitsPerPack)) && Number(r.unitsPerPack) >= 2)
    .map((r) => ({ name: r.name.trim(), unitsPerPack: Number(r.unitsPerPack) }));
}

// A stock count that always says what is being counted for products sold in packs:
// "5 cartons · 60 pieces". Products sold only by the piece keep the plain number.
export function stockLabel(product, quantity) {
  const q = Number(quantity) || 0;
  if (!product || !(product.packs || []).length) return String(q);
  const inPacks = stockInPacks(product, q);
  const pieces = `${q} ${unitWord(product.baseUnit, q)}`;
  return inPacks ? `${inPacks} · ${pieces}` : pieces;
}
