'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import PinPad from '@/components/PinPad';
import { pinLogin } from '@/lib/api';
import { faceSignInReady, readFacePin } from '@/lib/appLock';

// "Welcome back": the account remembered on this phone signs in with its 4-digit PIN (no email or password), or with Face ID /
// fingerprint when the person turned it on (the PIN is then released from the phone's secure storage and used the same way).
// account: { userId, name, deviceId, secret } from lib/appLock.js pinDevice().
// onSuccess(data) gets { token, user }; onUsePassword(message, code) is called when the PIN cannot be used any more
// (the phone was forgotten, too many wrong PINs, the password changed) so the password form can take over.
// code is the server's PIN_DEVICE_GONE or PIN_LOCKED: the login page keeps the PIN on the phone for the first and forgets it for the second.
export default function PinSignIn({ account, onSuccess, onUsePassword }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [canFace, setCanFace] = useState(false);
  const asking = useRef(false);

  const signIn = useCallback(
    async (pin) => {
      setBusy(true);
      setError('');
      try {
        const data = await pinLogin({ userId: account.userId, deviceId: account.deviceId, secret: account.secret, pin });
        onSuccess(data);
      } catch (err) {
        if (err.code === 'PIN_DEVICE_GONE' || err.code === 'PIN_LOCKED') {
          onUsePassword(err.message, err.code);
          return;
        }
        setError(err.message || 'Could not sign in. Try again.');
        setResetKey((k) => k + 1);
      } finally {
        setBusy(false);
      }
    },
    [account, onSuccess, onUsePassword]
  );

  const face = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const pin = await readFacePin(account.userId);
    asking.current = false;
    if (pin) signIn(pin);
  }, [account, signIn]);

  // Face ID is tried first when it is on (the keypad stays as the other way in)
  useEffect(() => {
    let alive = true;
    faceSignInReady(account.userId).then((ok) => {
      if (!alive) return;
      setCanFace(ok);
      if (ok) setTimeout(() => alive && face(), 350);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.userId]);

  const faceButton = canFace ? (
    <button type="button" onClick={face} disabled={busy} aria-label="Use Face ID or fingerprint" className="flex h-16 w-16 items-center justify-center rounded-full text-primary transition active:scale-95">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
        <path d="M9 10v1.5M15 10v1.5M12 10v3.5h-1M9 16c1.7 1.3 4.3 1.3 6 0" />
      </svg>
    </button>
  ) : null;

  return (
    <div className="flex flex-col items-center">
      <p className={`mb-6 min-h-5 text-center text-sm ${error ? 'text-red-600' : 'text-gray-500'}`}>{error || (canFace ? 'Type your 4-digit PIN, or use Face ID' : 'Type your 4-digit PIN')}</p>
      <PinPad onComplete={signIn} error={Boolean(error)} resetKey={resetKey} disabled={busy} extra={faceButton} />
    </div>
  );
}
