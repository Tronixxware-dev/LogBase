'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { Icon } from '@/components/Icons';
import { useNativeApp } from '@/lib/nativeApp';
import { autoAsked, dismissPrompt, enablePush, markAutoAsked, promptDismissed, pushPermission, startPush } from '@/lib/push';

// Inside the store app: connects the phone to LogBase's alerts, and once asks the person whether they want them.
// (The phone itself shows the real permission question after "Turn on".)
export default function PushSetup() {
  const inApp = useNativeApp();
  const router = useRouter();
  const { user } = useUser();
  const signedIn = Boolean(user);
  const [state, setState] = useState('unknown');
  const [hidden, setHidden] = useState(true);
  const [incoming, setIncoming] = useState(null);

  // an alert that arrives while the app is open: show it as a banner at the top for a few seconds
  useEffect(() => {
    if (!inApp) return undefined;
    let t = null;
    const onPush = (e) => {
      setIncoming((e && e.detail) || null);
      clearTimeout(t);
      t = setTimeout(() => setIncoming(null), 6000);
    };
    window.addEventListener('lb-push-received', onPush);
    return () => {
      window.removeEventListener('lb-push-received', onPush);
      clearTimeout(t);
    };
  }, [inApp]);

  useEffect(() => {
    if (!inApp || !signedIn) return undefined;
    let alive = true;
    startPush((link) => router.push(link));
    let timer = null;
    pushPermission().then((s) => {
      if (!alive) return;
      setState(s);
      // alerts are on by default: ask the phone for permission once, a moment after signing in
      if ((s === 'prompt' || s === 'prompt-with-rationale') && !autoAsked()) {
        timer = setTimeout(async () => {
          markAutoAsked();
          const result = await enablePush();
          if (!alive) return;
          setState(result);
          if (result !== 'granted') dismissPrompt();
        }, 2500);
      }
    });
    setHidden(promptDismissed());
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [inApp, signedIn, router]);

  const banner = incoming && (incoming.title || incoming.body) ? (
    <button
      type="button"
      onClick={() => {
        const link = incoming.link;
        setIncoming(null);
        if (typeof link === 'string' && link.startsWith('/')) router.push(link);
      }}
      className="fixed inset-x-3 z-[100] flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-3 text-left shadow-lg"
      style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black text-white">
        <Icon name="bell" className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-gray-900">{incoming.title}</span>
        {incoming.body && <span className="mt-0.5 block text-xs leading-snug text-gray-600">{incoming.body}</span>}
      </span>
    </button>
  ) : null;

  if (!inApp || !signedIn || hidden || (state !== 'prompt' && state !== 'prompt-with-rationale')) return banner;

  async function turnOn() {
    const result = await enablePush();
    setState(result);
    if (result !== 'granted') {
      dismissPrompt();
      setHidden(true);
    }
  }

  function notNow() {
    dismissPrompt();
    setHidden(true);
  }

  return (
    <>
    {banner}
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black text-white">
        <Icon name="bell" className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">Get alerts on this phone</p>
        <p className="mt-0.5 text-xs leading-snug text-gray-500">Low stock, big sales, returns and your end-of-day report, even when the app is closed.</p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={turnOn} className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white active:scale-[0.98]">
            Turn on
          </button>
          <button type="button" onClick={notNow} className="rounded-lg px-3 py-2 text-sm font-medium text-gray-500 hover:text-gray-800">
            Not now
          </button>
        </div>
      </div>
    </div>
    </>
  );
}
