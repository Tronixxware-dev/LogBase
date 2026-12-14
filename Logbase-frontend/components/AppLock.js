'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearToken } from '@/lib/api';
import PinPad from '@/components/PinPad';
import { MAX_PIN_TRIES, appLockEnabled, biometricAvailable, checkPin, clearAppLock, faceLockEnabled, idleLockMs, lockAfterMs, verifyFace } from '@/lib/appLock';
import { isNativeApp } from '@/lib/nativeApp';

function logOut() {
  clearAppLock();
  clearToken();
  window.location.href = '/login';
}

// Covers the app with a lock screen when it opens, when it comes back after being left for the time the owner chose (right away, by default),
// and when it is left open but untouched for a long while, until the 4-digit PIN is typed or Face ID / fingerprint is recognised
// (when the owner switched it on). The phone's own passcode is never used.
// Does nothing in a browser or when the owner has not set a PIN.
export default function AppLock() {
  const [locked, setLocked] = useState(false);
  const [canFace, setCanFace] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [tries, setTries] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const hiddenAt = useRef(0);
  const asking = useRef(false);
  const lockedRef = useRef(false);
  const lastActive = useRef(Date.now());
  const quietUntil = useRef(0); // the Face ID sheet makes the app look "left" for a moment: that is not leaving

  function open() {
    try {
      sessionStorage.setItem('lb_unlocked', '1');
    } catch {
      // fine: it just asks again after a refresh
    }
    lockedRef.current = false;
    lastActive.current = Date.now();
    setLocked(false);
  }

  const face = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const ok = await verifyFace();
    asking.current = false;
    quietUntil.current = Date.now() + 2000;
    if (ok) {
      try {
        sessionStorage.setItem('lb_unlocked', '1');
      } catch {
        // fine
      }
      lockedRef.current = false;
      lastActive.current = Date.now();
      setLocked(false);
    }
  }, []);

  const lock = useCallback(async () => {
    setWrong(false);
    setTries(0);
    setResetKey((k) => k + 1);
    lockedRef.current = true;
    setLocked(true);
    // Face ID / fingerprint first when it is on and works here; the PIN pad stays as the other way in
    const useFace = faceLockEnabled() && (await biometricAvailable());
    setCanFace(useFace);
    if (useFace) face();
  }, [face]);

  // on launch
  useEffect(() => {
    if (!isNativeApp() || !appLockEnabled()) return;
    // a refresh (pull down) reloads the page inside the same session: no need to ask again
    try {
      if (sessionStorage.getItem('lb_unlocked') === '1') return;
    } catch {
      // no session storage: ask as usual
    }
    lock();
  }, [lock]);

  // when the app comes back
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    function onChange() {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      const since = hiddenAt.current;
      hiddenAt.current = 0;
      lastActive.current = Date.now();
      if (!since || !appLockEnabled() || lockedRef.current) return;
      if (asking.current || Date.now() < quietUntil.current) return;
      if (Date.now() - since >= lockAfterMs()) lock();
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [lock]);

  // when the app is left open but nobody touches it for a long while
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    const mark = () => {
      lastActive.current = Date.now();
    };
    const events = ['touchstart', 'pointerdown', 'mousedown', 'keydown', 'scroll'];
    events.forEach((name) => window.addEventListener(name, mark, { passive: true, capture: true }));
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden' || lockedRef.current || asking.current || !appLockEnabled()) return;
      if (Date.now() - lastActive.current >= idleLockMs()) lock();
    }, 10000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, mark, { capture: true }));
      clearInterval(timer);
    };
  }, [lock]);

  async function onPin(pin) {
    if (await checkPin(pin)) {
      open();
      return;
    }
    const used = tries + 1;
    setTries(used);
    setWrong(true);
    setResetKey((k) => k + 1);
    if (used >= MAX_PIN_TRIES) logOut(); // too many wrong tries: sign out of this phone
  }

  if (!locked) return null;

  const left = MAX_PIN_TRIES - tries;

  const faceButton = canFace ? (
    <button type="button" onClick={face} aria-label="Use Face ID or fingerprint" className="flex h-16 w-16 items-center justify-center rounded-full text-primary transition active:scale-95">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
        <path d="M9 10v1.5M15 10v1.5M12 10v3.5h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
      </svg>
    </button>
  ) : null;

  return (
    <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <h1 className="text-xl font-semibold text-gray-900">Enter your PIN</h1>
      <p className={`mt-1 mb-8 text-sm ${wrong ? 'text-red-600' : 'text-gray-500'}`}>
        {wrong ? `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.` : canFace ? 'Type your 4-digit PIN, or use Face ID.' : 'Type your 4-digit PIN to open LogBase.'}
      </p>

      <PinPad onComplete={onPin} error={wrong} resetKey={resetKey} extra={faceButton} />

      <button type="button" onClick={logOut} className="mt-8 text-sm font-medium text-gray-500 hover:text-gray-800">
        Forgot PIN? Log out
      </button>
    </div>
  );
}
