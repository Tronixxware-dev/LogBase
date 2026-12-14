'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearToken } from '@/lib/api';
import { useUser } from '@/components/UserProvider';
import PinPad from '@/components/PinPad';
import { MAX_PIN_TRIES, appLockEnabled, biometricAvailable, checkPin, claimLock, clearAppLock, faceLockEnabled, idleLockMs, lockAfterMs, pinDevice, setPinSetup, verifyFace, wantsPinSetup } from '@/lib/appLock';
import { savePin } from '@/lib/pinSetup';
import { isNativeApp } from '@/lib/nativeApp';

function logOut() {
  clearAppLock();
  clearToken();
  window.location.href = '/login';
}

// Two steps: choose a PIN, then type it again. onDone(pin) saves it (it may throw a message that is shown under the title).
function NewPinFlow({ title, subtitle, onDone, onCancel, cancelLabel }) {
  const [first, setFirst] = useState('');
  const [message, setMessage] = useState('');
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  async function onPin(pin) {
    if (!first) {
      setFirst(pin);
      setBad(false);
      setMessage('');
      setResetKey((k) => k + 1);
      return;
    }
    if (pin !== first) {
      setFirst('');
      setBad(true);
      setMessage('The two PINs did not match. Choose a PIN again.');
      setResetKey((k) => k + 1);
      return;
    }
    setBusy(true);
    try {
      await onDone(pin);
    } catch (err) {
      setFirst('');
      setBad(true);
      setMessage((err && err.message) || 'The PIN could not be saved. Try again.');
      setResetKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      <p className={`mt-1 mb-8 max-w-xs text-sm ${bad ? 'text-red-600' : 'text-gray-500'}`}>{message || (first ? 'Type the same PIN again.' : subtitle)}</p>
      <PinPad onComplete={onPin} error={bad} resetKey={resetKey} disabled={busy} />
      <button type="button" onClick={onCancel} disabled={busy} className="mt-8 text-sm font-medium text-gray-500 hover:text-gray-800">
        {cancelLabel}
      </button>
    </>
  );
}

// Covers the app with a lock screen when it opens, when it comes back after being left for the time the owner chose (right away, by default),
// and when it is left open but untouched for a long while, until the 4-digit PIN is typed or Face ID / fingerprint is recognised
// (when the owner switched it on). The phone's own passcode is never used.
// Does nothing in a browser or when the owner has not set a PIN.
export default function AppLock() {
  const { user } = useUser();
  const userId = user ? String(user.id) : '';
  const [locked, setLocked] = useState(false);
  const [canFace, setCanFace] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [tries, setTries] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [mode, setMode] = useState('pin'); // 'pin' | 'forgot' (type the account password) | 'newpin' (choose a new one)
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [setupOpen, setSetupOpen] = useState(false); // "Create a PIN" after a password sign-in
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
    setMode('pin');
    setPassword('');
    setPasswordError('');
    setLocked(true);
    // Face ID / fingerprint first when it is on and works here; the PIN pad stays as the other way in
    const useFace = faceLockEnabled() && (await biometricAvailable());
    setCanFace(useFace);
    if (useFace) face();
  }, [face]);

  // on launch
  useEffect(() => {
    if (!isNativeApp()) return;
    claimLock(userId); // a PIN left by another account on this phone is removed
    if (!appLockEnabled()) return;
    // a refresh (pull down) reloads the page inside the same session: no need to ask again
    try {
      if (sessionStorage.getItem('lb_unlocked') === '1') return;
    } catch {
      // no session storage: ask as usual
    }
    lock();
  }, [lock, userId]);

  // right after a password sign-in in the app: offer to create a PIN (it can be skipped)
  useEffect(() => {
    if (!isNativeApp() || !userId) return;
    if (!appLockEnabled() && wantsPinSetup()) setSetupOpen(true);
  }, [userId]);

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
      // a PIN made before PIN sign-in existed: the digits are in hand now, so register this phone's PIN sign-in quietly
      if (!pinDevice() && user) savePin(pin, user, { quiet: true }).catch(() => {});
      open();
      return;
    }
    const used = tries + 1;
    setTries(used);
    setWrong(true);
    setResetKey((k) => k + 1);
    if (used >= MAX_PIN_TRIES) logOut(); // too many wrong tries: sign out of this phone
  }

  if (!locked) {
    if (!setupOpen) return null;
    return (
      <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
        <NewPinFlow
          title="Create a PIN"
          subtitle="Use it to open LogBase on this phone, and to sign in after you log out."
          cancelLabel="Skip for now"
          onCancel={() => {
            setPinSetup(false);
            setSetupOpen(false);
          }}
          onDone={async (pin) => {
            await savePin(pin, user);
            setSetupOpen(false);
          }}
        />
      </div>
    );
  }

  const left = MAX_PIN_TRIES - tries;

  const faceButton = canFace ? (
    <button type="button" onClick={face} aria-label="Use Face ID or fingerprint" className="flex h-16 w-16 items-center justify-center rounded-full text-primary transition active:scale-95">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
        <path d="M9 10v1.5M15 10v1.5M12 10v3.5h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
      </svg>
    </button>
  ) : null;

  const lockIcon = (
    <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    </div>
  );

  // Forgot PIN: the account password proves who it is, then a new PIN is chosen
  if (mode === 'forgot') {
    return (
      <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
        {lockIcon}
        <h1 className="text-xl font-semibold text-gray-900">Forgot your PIN?</h1>
        <p className={`mt-1 mb-6 max-w-xs text-sm ${passwordError ? 'text-red-600' : 'text-gray-500'}`}>{passwordError || 'Type your account password, then choose a new PIN.'}</p>
        <form
          className="w-full max-w-xs space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!password) return;
            setPasswordError('');
            setMode('newpin');
          }}
        >
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Your password"
            aria-label="Your account password"
            className="h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-sm text-gray-900 shadow-xs"
          />
          <button type="submit" disabled={!password} className="h-12 w-full rounded-xl bg-primary text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-50">
            Continue
          </button>
        </form>
        <button type="button" onClick={() => setMode('pin')} className="mt-6 text-sm font-medium text-gray-500 hover:text-gray-800">
          Back to PIN
        </button>
      </div>
    );
  }

  if (mode === 'newpin') {
    return (
      <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
        <NewPinFlow
          title="Choose a new PIN"
          subtitle="Use it to open LogBase on this phone."
          cancelLabel="Cancel"
          onCancel={() => setMode('pin')}
          onDone={async (pin) => {
            try {
              await savePin(pin, user, { password });
            } catch (err) {
              // a wrong password goes back to the password step; anything else (offline...) is shown under the title
              if (/password/i.test((err && err.message) || '')) {
                setPasswordError(err.message);
                setMode('forgot');
                return;
              }
              throw err;
            }
            setPassword('');
            open();
          }}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-white px-6 text-center">
      {lockIcon}
      <h1 className="text-xl font-semibold text-gray-900">Enter your PIN</h1>
      <p className={`mt-1 mb-8 text-sm ${wrong ? 'text-red-600' : 'text-gray-500'}`}>
        {wrong ? `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.` : canFace ? 'Type your 4-digit PIN, or use Face ID.' : 'Type your 4-digit PIN to open LogBase.'}
      </p>

      <PinPad onComplete={onPin} error={wrong} resetKey={resetKey} extra={faceButton} />

      <button type="button" onClick={() => setMode('forgot')} className="mt-8 text-sm font-medium text-gray-500 hover:text-gray-800">
        Forgot PIN?
      </button>
    </div>
  );
}
