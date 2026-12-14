'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getBilling } from '@/lib/api';
import { planLines } from '@/lib/billing';
import PageHeader from '@/components/PageHeader';
import PlanStatus from '@/components/PlanStatus';
import { useUser } from '@/components/UserProvider';
import { openPlansOnWeb, usePlansHidden, usePlansOnWeb } from '@/lib/nativeApp';
import { formatMoney } from '@/lib/format';
import { businessTypeOf, isOrderBased } from '@/lib/businessTypes';
import { ErrorBanner, LoadingState, cardClass, primaryButtonClass } from '@/components/ui';

// What each plan includes, for the store apps: no prices, no buttons and no links out (the apps sell nothing).
// On the website this page sends people to the Billing page, where plans are chosen and paid for.
export default function PlansInfoPage() {
  const router = useRouter();
  const { user } = useUser();
  const inApp = usePlansHidden();
  const onWeb = usePlansOnWeb(); // prices, and a button that continues on the website
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!inApp) return undefined;
    let alive = true;
    getBilling()
      .then((d) => alive && setData(d))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [inApp]);

  // coming back from the browser after paying: look again, so the plan shows up without restarting the app
  useEffect(() => {
    if (!inApp) return undefined;
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      getBilling()
        .then((d) => {
          setData(d);
          window.dispatchEvent(new Event('logbase:billing-changed'));
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [inApp]);

  useEffect(() => {
    // usePlansHidden says "no" on the first paint: wait a moment before treating this as the website
    const t = setTimeout(() => {
      if (!window.navigator.userAgent.includes('LogBaseApp')) router.replace('/dashboard/billing');
    }, 300);
    return () => clearTimeout(t);
  }, [router]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingState label="Loading…" />;

  const sub = data.subscription;
  const orderBased = isOrderBased(businessTypeOf(user));
  const noun = (sub && sub.orderNoun) || 'orders';
  const plans = data.plans || [];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={onWeb ? 'Plans & pricing' : 'Plans'} subtitle={onWeb ? 'What each LogBase plan includes and costs.' : 'What each LogBase plan includes.'} />
      <PlanStatus />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = sub && sub.plan === plan.key;
          return (
            <div key={plan.key} className={`${cardClass} flex flex-col p-4 ${isCurrent ? 'border-primary ring-1 ring-primary' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-gray-900">{plan.name}</h2>
                {isCurrent && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Your plan</span>}
              </div>
              <p className="mt-1 text-xs text-gray-500">{plan.tagline}</p>
              {onWeb && (
                <p className="mt-2 text-gray-900">
                  <span className="text-xl font-bold">{plan.monthly === 0 ? 'Free' : formatMoney(plan.monthly)}</span>
                  {plan.monthly !== 0 && <span className="text-xs text-gray-500"> a month</span>}
                  {plan.yearly !== 0 && <span className="block text-xs text-gray-500">or {formatMoney(plan.yearly)} a year</span>}
                </p>
              )}
              <ul className="mt-3 space-y-2 text-sm">
                {planLines(plan, { orderNoun: orderBased ? noun : undefined }).map((line) => (
                  <li key={line.text} className={`flex gap-2 ${line.included ? 'text-gray-700' : 'text-gray-400 line-through'}`}>
                    <span aria-hidden="true" className={line.included ? 'text-green-600' : 'text-gray-300'}>
                      {line.included ? '✓' : '–'}
                    </span>
                    <span>{line.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {onWeb ? (
        <div className={`${cardClass} mt-5 p-5 text-center`}>
          <h2 className="text-base font-semibold text-gray-900">Ready to upgrade?</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
            Payment is completed on the LogBase website. Tap the button, sign in with the same account you use here, choose your plan and pay. When you are done, come back to the app and your plan will be updated.
          </p>
          <button type="button" onClick={openPlansOnWeb} className={`${primaryButtonClass} mt-4`}>
            Continue on the web
          </button>
        </div>
      ) : (
        <p className="mt-5 text-center text-xs text-gray-500">Your plan is managed on your LogBase account.</p>
      )}
    </div>
  );
}
