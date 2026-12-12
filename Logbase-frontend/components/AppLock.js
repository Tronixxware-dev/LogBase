'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearToken } from '@/lib/api';
import PinPad from '@/components/PinPad';
import { LOCK_AFTER_MS, MAX_PIN_TRIES, appLockEnabled, biometricAvailable, checkPin, clearAppLock, faceLockEnabled, hasPin, verifyOwner } from '@/lib/appLock';
import { isNativeApp } from '@/lib/nativeApp';

function logOut() {
  clearAppLock();
  clearToken();
  window.location.href = '/login';
}

// Covers the app with a lock screen on launch and when it comes back after more than 30 seconds, until the 4-digit PIN is typed
// or Face ID / fingerprint passes. Does nothing in a browser or when the owner has not turned the lock on.
export default function AppLock() {
  const [locked, setLocked] = useState(false);
  const [pinMode, setPinMode] = useState(false); // a PIN is set: show the number pad
  const [canFace, setCanFace] = useState(false); // Face ID / fingerprint is on and works on this phone
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [tries, setTries] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const hiddenAt = useRef(0);
  const asking = useRef(false);

  const face = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    const ok = await verifyOwner();
    asking.current = false;
    setBusy(false);
    if (ok) setLocked(false);
  }, []);

  const lock = useCallback(async () => {
    const pin = hasPin();
    const wantsFace = faceLockEnabled();
    const available = wantsFace ? await biometricAvailable() : false;
    setPinMode(pin);
    setCanFace(wantsFace && (available || !pin));
    setWrong(false);
    setTries(0);
    setResetKey((k) => k + 1);
    setLocked(true);
    // Face ID first when it is on; the PIN pad stays underneath as the other way in
    if (wantsFace && (available || !pin)) face();
  }, [face]);

  // on launch
  useEffect(() => {
    if (!isNativeApp() || !appLockEnabled()) return;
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
      if (!appLockEnabled() || !hiddenAt.current) return;
      if (Date.now() - hiddenAt.current >= LOCK_AFTER_MS) lock();
      hiddenAt.current = 0;
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [lock]);

  async function onPin(pin) {
    const ok = await checkPin(pin);
    if (ok) {
      setLocked(false);
      return;
    }
    const used = tries + 1;
    setTries(used);
    setWrong(true);
    setResetKey((k) => k + 1);
    if (used >= MAX_PIN_TRIES) logOut(); // too many wrong tries: sign out of this phone
  }

  if (!locked) return null;

  const faceButton = canFace && pinMode ? (
    <button type="button" onClick={face} disabled={busy} aria-label="Use Face ID or fingerprint" className="flex h-16 w-16 items-center justify-center rounded-full text-primary transition active:scale-95 disabled:opacity-50">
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
      <h1 className="text-xl font-semibold text-gray-900">{pinMode ? 'Enter your PIN' : 'LogBase is locked'}</h1>
      <p className={`mt-1 mb-8 text-sm ${wrong ? 'text-red-600' : 'text-gray-500'}`}>
        {pinMode
          ? wrong
            ? `Wrong PIN. ${MAX_PIN_TRIES - tries} ${MAX_PIN_TRIES - tries === 1 ? 'try' : 'tries'} left.`
            : canFace
              ? 'Type your 4-digit PIN, or use Face ID.'
              : 'Type your 4-digit PIN to open LogBase.'
          : 'Use your face, fingerprint or phone lock to open it.'}
      </p>

      {pinMode ? (
        <PinPad onComplete={onPin} error={wrong} resetKey={resetKey} extra={faceButton} />
      ) : (
        <button
          type="button"
          onClick={face}
          disabled={busy}
          className="inline-flex items-center justify-center rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-white transition hover:bg-primary-dark disabled:opacity-60"
        >
          {busy ? 'Checking…' : 'Unlock'}
        </button>
      )}

      <button type="button" onClick={logOut} className="mt-8 text-sm font-medium text-gray-500 hover:text-gray-800">
        {pinMode ? 'Forgot PIN? Log out' : 'Log out instead'}
      </button>
    </div>
  );
}
