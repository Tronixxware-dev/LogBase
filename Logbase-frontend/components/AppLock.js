'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearToken } from '@/lib/api';
import { LOCK_AFTER_MS, appLockEnabled, verifyOwner } from '@/lib/appLock';
import { isNativeApp } from '@/lib/nativeApp';

// Covers the app with a lock screen on launch and when it comes back after more than 30 seconds, until Face ID / fingerprint
// passes. Does nothing in a browser, in an older store build, or when the owner has not turned the lock on.
export default function AppLock() {
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const hiddenAt = useRef(0);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    const ok = await verifyOwner();
    asking.current = false;
    setBusy(false);
    if (ok) setLocked(false);
  }, []);

  // on launch
  useEffect(() => {
    if (!isNativeApp() || !appLockEnabled()) return;
    setLocked(true);
    unlock();
  }, [unlock]);

  // when the app comes back
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    function onChange() {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      if (!appLockEnabled() || !hiddenAt.current) return;
      if (Date.now() - hiddenAt.current >= LOCK_AFTER_MS) {
        setLocked(true);
        unlock();
      }
      hiddenAt.current = 0;
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [unlock]);

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <h1 className="text-xl font-semibold text-gray-900">LogBase is locked</h1>
      <p className="mt-1 text-sm text-gray-500">Use your face, fingerprint or phone lock to open it.</p>
      <button
        type="button"
        onClick={unlock}
        disabled={busy}
        className="mt-6 inline-flex items-center justify-center rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-white transition hover:bg-primary-dark disabled:opacity-60"
      >
        {busy ? 'Checking…' : 'Unlock'}
      </button>
      <button
        type="button"
        onClick={() => {
          clearToken();
          window.location.href = '/login';
        }}
        className="mt-4 text-sm font-medium text-gray-500 hover:text-gray-800"
      >
        Log out instead
      </button>
    </div>
  );
}
