// The tailor's words and sums: the measurements a tailor takes, and the totals of an order.

import { formatDate, formatMoney } from '@/lib/format';
import { whatsappLink } from '@/lib/receipt';

// Every measurement a tailor might take, grouped, for the "add a measurement" buttons. A tailor can also type their own.
export const MEASURE_GROUPS = [
  {
    label: 'Top',
    names: ['Neck', 'Shoulder', 'Chest', 'Bust', 'Under bust', 'Waist', 'Hip', 'Back', 'Top length', 'Sleeve length', 'Round sleeve', 'Wrist', 'Armhole', 'Nipple to nipple', 'Shoulder to bust', 'Blouse length'],
  },
  { label: 'Trouser & skirt', names: ['Trouser length', 'Thigh', 'Knee', 'Base', 'Crotch', 'Skirt length', 'Gown length', 'Wrapper length'] },
  { label: 'Other', names: ['Agbada length', 'Agbada width', 'Head', 'Height'] },
];

export const ALL_MEASURES = MEASURE_GROUPS.flatMap((g) => g.names);

export const UNITS = [
  { value: 'in', label: 'Inches' },
  { value: 'cm', label: 'Centimetres' },
];

// "2026-11-05" from a date the server sent (the date as the person typed it, whatever time zone)
export function dayOf(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

export function unitShort(unit) {
  return unit === 'cm' ? 'cm' : 'in';
}

// "2 × Agbada, Cap"
export function piecesText(pieces) {
  return (pieces || []).map((p) => `${p.quantity > 1 ? `${p.quantity} × ` : ''}${p.style}`).join(', ');
}

export function pieceLine(p) {
  return (Number(p.price) || 0) * (Number(p.quantity) || 1);
}

export function ordersTotal(pieces, discount = 0) {
  const sum = (pieces || []).reduce((s, p) => s + pieceLine(p), 0);
  return Math.max(Math.round((sum - (Number(discount) || 0)) * 100) / 100, 0);
}

// The measurements as a list of rows for a form: the boxes a garment needs, with any value already known
export function rowsFor(names, known = []) {
  const byName = new Map((known || []).map((m) => [m.name.toLowerCase(), m.value]));
  const rows = names.map((name) => ({ name, value: byName.get(name.toLowerCase()) || '' }));
  // measurements that are known but not in the garment's list stay (they were taken for a reason)
  for (const m of known || []) {
    if (!names.some((n) => n.toLowerCase() === m.name.toLowerCase())) rows.push({ name: m.name, value: m.value });
  }
  return rows;
}

// The filled boxes only, ready to send
export function filledRows(rows) {
  return (rows || []).filter((r) => r.name.trim() && String(r.value).trim()).map((r) => ({ name: r.name.trim(), value: String(r.value).trim() }));
}

// The WhatsApp message that fits where a tailor order is, for the "tell the customer" button on the order.
export function whatsappMessage(order, businessName) {
  const name = (order.customerName || '').split(' ')[0] || 'there';
  const sign = businessName ? `\n\nThank you,\n${businessName}` : '\n\nThank you.';
  const balance = order.balance > 0 ? `\nBalance to pay: ${formatMoney(order.balance)}` : '';
  const what = piecesText(order.pieces);
  const outfit = what ? `${order.code} (${what})` : order.code;
  const next = (order.fittings || []).filter((f) => f.status === 'scheduled' && new Date(f.at) >= new Date()).sort((a, b) => new Date(a.at) - new Date(b.at))[0];

  switch (order.status) {
    case 'cutting':
    case 'sewing':
      return { label: 'Tell the customer work has started', text: `Hello ${name}, we have started work on your outfit ${outfit}.${order.dueDate ? ` It will be ready on ${formatDate(order.dueDate)}.` : ''}${sign}` };
    case 'fitting':
      return { label: 'Invite the customer for a fitting', text: `Hello ${name}, your outfit ${outfit} is ready for a fitting.${next ? ` Please come on ${formatDate(next.at)}.` : ' Please come in when you can.'}${sign}` };
    case 'finishing':
      return { label: 'Tell the customer it is nearly ready', text: `Hello ${name}, your outfit ${outfit} is being finished and will be ready soon.${order.dueDate ? ` Promised: ${formatDate(order.dueDate)}.` : ''}${sign}` };
    case 'ready':
      return { label: 'Tell the customer it is ready', text: `Hello ${name}, your outfit ${outfit} is ready for pick-up.${balance}\nPlease bring your slip.${sign}` };
    case 'delivered':
      return { label: 'Send a thank-you', text: `Hello ${name}, thank you for choosing us. We hope you enjoy your outfit ${order.code}.${sign}` };
    default:
      return { label: 'Message the customer', text: `Hello ${name}, we have received your order ${outfit}.${order.dueDate ? ` It will be ready on ${formatDate(order.dueDate)}.` : ''}${balance}${sign}` };
  }
}

export function whatsappUrlFor(order, businessName) {
  return whatsappLink(order.customerPhone, whatsappMessage(order, businessName).text);
}
