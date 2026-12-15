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
      t = setTimeout(() => setIncoming(null), 10000);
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
    <div className="fixed inset-x-3 z-[100]" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
      <div
        className="relative overflow-hidden rounded-2xl p-3.5 pr-10 text-white shadow-xl"
        style={{ backgroundColor: '#000', border: '1px solid rgba(45, 212, 191, 0.45)', boxShadow: '0 12px 30px rgb(0 0 0 / 0.5), 0 0 0 1px rgb(13 148 136 / 0.15)' }}
        role="alert"
      >
        <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-teal-400/15" aria-hidden="true" />
        <button
          type="button"
          onClick={() => {
            const link = incoming.link;
            setIncoming(null);
            if (typeof link === 'string' && link.startsWith('/')) router.push(link);
          }}
          className="relative flex w-full items-start gap-3 text-left"
        >
          <svg viewBox="8 10 48 46" className="h-10 w-10 shrink-0" role="img" aria-label="LogBase" strokeWidth="2.5" strokeLinejoin="round">
            <path d="M32 33 51 42 32 51 13 42Z" fill="#0d9488" stroke="#0d9488" transform="translate(32 33) scale(1.15) translate(-32 -33)" />
            <path d="M32 24 51 33 32 42 13 33Z" fill="#14b8a6" stroke="#14b8a6" transform="translate(32 33) scale(1.15) translate(-32 -33)" />
            <path d="M32 15 51 24 32 33 13 24Z" fill="#2dd4bf" stroke="#2dd4bf" transform="translate(32 33) scale(1.15) translate(-32 -33)" />
          </svg>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight">{incoming.title}</span>
            {incoming.body && <span className="mt-1 block text-[13px] leading-snug text-white/90">{incoming.body}</span>}
            <span className="mt-1.5 block text-[11px] font-medium uppercase tracking-wide text-teal-300">LogBase · now</span>
          </span>
        </button>
        <button type="button" onClick={() => setIncoming(null)} aria-label="Close" className="absolute right-2.5 top-2.5 rounded-full p-1 text-white/80 active:bg-white/20">
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>
    </div>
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
