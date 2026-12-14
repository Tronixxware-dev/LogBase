'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getBilling } from '@/lib/api';
import { bannerFor, inAppNotice, shopNotice } from '@/lib/billing';
import { useUser } from '@/components/UserProvider';
import { usePlansHidden, usePlansOnWeb } from '@/lib/nativeApp';

const STYLE = {
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  bad: 'border-red-200 bg-red-50 text-red-800',
};

// A strip at the top of the dashboard for the administrator when the plan is about to end or a limit is close
// (or has ended). Nothing is shown for anyone else, or when all is well.
export default function BillingBanner() {
  const { isOwner } = useUser();
  const inApp = usePlansHidden();
  const onWeb = usePlansOnWeb();
  const pathname = usePathname();
  const [sub, setSub] = useState(null);
  const [autoRenew, setAutoRenew] = useState(null);
  const [usage, setUsage] = useState(null);
  const [shop, setShop] = useState(null);

  const load = useCallback(() => {
    getBilling()
      .then((data) => {
        setSub(data.subscription);
        setAutoRenew(data.autoRenew || null);
        setUsage(data.usage || null);
        setShop(data.onlineShop || null);
      })
      .catch(() => setSub(null)); // a banner is never worth an error message
  }, []);

  useEffect(() => {
    if (!isOwner) return undefined;
    load();
    window.addEventListener('logbase:billing-changed', load);
    return () => window.removeEventListener('logbase:billing-changed', load);
  }, [isOwner, load]);

  // a plan that holds a limited number of units: look again as the person moves around, so what they just added is counted
  const limited = Boolean(sub && sub.limits && sub.limits.stocks != null);
  useEffect(() => {
    if (isOwner && limited) load();
  }, [pathname, isOwner, limited, load]);

  if (!isOwner || pathname.startsWith('/dashboard/billing')) return null;

  // Inside the store app there is no Billing page and no buying: the strip only says where the business stands against its plan.
  if (inApp) {
    const notice = inAppNotice(sub, usage) || shopNotice(shop, true);
    if (!notice) return null;
    return (
      <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm print:hidden ${STYLE[notice.tone] || STYLE.warn}`} role="status">
        <span>{notice.text}</span>
        {onWeb && (
          <Link href="/dashboard/plans" className="font-medium underline underline-offset-2">
            Plans & pricing
          </Link>
        )}
      </div>
    );
  }

  const banner = bannerFor(sub, autoRenew, usage) || shopNotice(shop, false);
  if (!banner) return null;

  return (
    <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm print:hidden ${STYLE[banner.tone] || STYLE.warn}`} role="status">
      <span>{banner.text}</span>
      <Link href="/dashboard/billing" className="font-medium underline underline-offset-2">
        {banner.cta}
      </Link>
    </div>
  );
}
