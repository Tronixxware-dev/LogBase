// Debt reminders: the words, and how long ago the last one went. The message is sent from the person's own WhatsApp (LogBase opens it
// with the text already typed in), so LogBase only knows that "Remind" was tapped, not that the message was actually sent.

import { formatMoney } from '@/lib/format';
import { whatsappLink } from '@/lib/receipt';

const DAY = 24 * 60 * 60 * 1000;
export const REMIND_AFTER_DAYS = 7; // a customer not reminded for this long is "due" a reminder

export function daysSince(value) {
  if (!value) return null;
  return Math.max(Math.floor((Date.now() - new Date(value).getTime()) / DAY), 0);
}

// How many reminders this debt has had. An old count (from a debt that was paid long ago) is ignored.
export function remindersSent(customer) {
  const age = daysSince(customer.lastRemindedAt);
  if (age === null || age > 60) return 0;
  return Number(customer.remindCount) || 0;
}

export function reminderLabel(customer) {
  const age = daysSince(customer.lastRemindedAt);
  if (age === null) return 'Not reminded yet';
  if (age === 0) return 'Reminded today';
  if (age === 1) return 'Reminded yesterday';
  return `Reminded ${age} days ago`;
}

// True when this person owes money and has not been reminded recently
export function isDue(customer) {
  if (!(customer.balance > 0)) return false;
  const age = daysSince(customer.lastRemindedAt);
  return age === null || age >= REMIND_AFTER_DAYS;
}

// Friendly the first time, firmer after that.
export function reminderText(customer, businessName, org) {
  const name = (customer.name || '').split(' ')[0] || 'there';
  const owed = formatMoney(customer.balance);
  const sent = remindersSent(customer);
  const shop = businessName || 'us';
  const lines = [];
  if (sent === 0) {
    lines.push(`Hello ${name}, a friendly reminder from ${shop}: you have an outstanding balance of ${owed} with us. Please arrange payment when you can.`);
  } else if (sent === 1) {
    lines.push(`Hello ${name}, this is a reminder from ${shop}: your balance of ${owed} is still unpaid. Kindly pay today, or let us know when you will.`);
  } else {
    lines.push(`Hello ${name}, your balance of ${owed} with ${shop} is overdue. Please settle it as soon as possible${org && org.phone ? `, or call us on ${org.phone} so we can agree a plan` : ', or contact us so we can agree a plan'}.`);
  }
  const details = org && org.paymentDetails ? String(org.paymentDetails).trim() : '';
  if (details) lines.push('', 'You can pay to:', details);
  lines.push('', 'Thank you.');
  return lines.join('\n');
}

export function reminderLink(customer, businessName, org) {
  return whatsappLink(customer.phone, reminderText(customer, businessName, org));
}
