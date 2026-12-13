'use client';

import { markCustomerReminded } from '@/lib/api';
import { Icon } from '@/components/Icons';
import { useUser } from '@/components/UserProvider';
import { reminderLink } from '@/lib/reminders';

// "Remind on WhatsApp": opens WhatsApp with a reminder typed in for this customer, and notes that a reminder was sent.
// `onReminded` gets { _id, lastRemindedAt, remindCount } so the list can show "Reminded today".
export default function RemindButton({ customer, onReminded, compact = false }) {
  const { user, settings } = useUser();
  if (!customer || !(customer.balance > 0)) return null;
  const href = reminderLink(customer, user?.businessName, settings.organization);

  function noted(e) {
    e.stopPropagation(); // inside a clickable row: do not also open the customer
    markCustomerReminded(customer._id)
      .then((data) => data && data.customer && onReminded && onReminded(data.customer))
      .catch(() => {}); // the reminder itself still opens: only the note is lost
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={noted}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-green-300 bg-green-50 font-medium text-green-800 transition hover:bg-green-100 ${compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'}`}
    >
      <Icon name="send" className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      Remind
    </a>
  );
}
