'use client';

import Link from 'next/link';

// "Show in my online shop" switch on a product. The online shop itself is switched on in Settings.
// form: { showOnline }   onChange: (fieldName, newValue)
export default function ShowOnlineField({ form, onChange }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-4">
      <input type="checkbox" checked={Boolean(form.showOnline)} onChange={(e) => onChange('showOnline', e.target.checked)} className="mt-1" />
      <span>
        <span className="block text-sm font-medium text-gray-900">Show in my online shop</span>
        <span className="block text-xs text-gray-500">
          Customers see the photos, the price and whether it is in stock, and can order on WhatsApp. They never see your cost price or how many you have. The online shop is free for your first month, then it is part of the Business plan.{' '}
          <Link href="/dashboard/settings/online-shop" className="font-medium text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
            Set up your online shop
          </Link>
        </span>
      </span>
    </label>
  );
}
