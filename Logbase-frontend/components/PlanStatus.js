'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getBilling } from '@/lib/api';
import { planLine } from '@/lib/billing';
import { useUser } from '@/components/UserProvider';
import { usePlansHidden, usePlansOnWeb } from '@/lib/nativeApp';

const TONE = {
  good: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  bad: 'border-red-200 bg-red-50 text-red-800',
};

// The administrator's plan at a glance, at the top of Settings: which plan, when it ends, and where the online shop stands.
// Inside the store app there is no Billing page, so no link there.
export default function PlanStatus() {
  const { isOwner } = useUser();
  const inApp = usePlansHidden();
  const onWeb = usePlansOnWeb();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!isOwner) return undefined;
    let alive = true;
    getBilling()
      .then((d) => alive && setData(d))
      .catch(() => {}); // a status card is never worth an error message
    return () => {
      alive = false;
    };
  }, [isOwner]);

  if (!isOwner || !data) return null;
  const line = planLine(data.subscription, data.onlineShop, inApp);
  if (!line) return null;

  return (
    <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${TONE[line.tone] || TONE.good}`}>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Your plan</p>
        <p className="text-base font-semibold">{line.title}</p>
        <p className="text-sm opacity-90">{line.detail}</p>
      </div>
      {!inApp && (
        <Link href="/dashboard/billing" className="text-sm font-medium underline underline-offset-2">
          Plans and billing
        </Link>
      )}
      {onWeb && (
        <Link href="/dashboard/plans" className="text-sm font-medium underline underline-offset-2">
          Plans & pricing
        </Link>
      )}
    </div>
  );
}
