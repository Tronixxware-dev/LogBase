'use client';

import { useEffect, useState } from 'react';
import PinPad from '@/components/PinPad';
import { useUser } from '@/components/UserProvider';
import { LOCK_OPTIONS, biometricAvailable, checkPin, clearPin, faceLockEnabled, getLockAfter, hasPin, pinDevice, setFaceLockEnabled, setLockAfter, storeFacePin, verifyFace } from '@/lib/appLock';
import { removeDevicePin } from '@/lib/api';
import { savePin } from '@/lib/pinSetup';
import { isNativeApp } from '@/lib/nativeApp';
import { cardClass } from '@/components/ui';

// "App lock" card on the profile page. Only shown inside the store app. The owner sets a 4-digit PIN that stays on this phone and,
// where the phone can recognise a face or fingerprint, can add Face ID on top of it. The phone's own passcode is never used.
export default function AppLockCard() {
  const { user } = useUser();
  const [inApp, setInApp] = useState(false);
  const [pinSet, setPinSet] = useState(false);
  const [faceAvailable, setFaceAvailable] = useState(false);
  const [faceOn, setFaceOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('idle'); // idle | old-change | old-remove | new | confirm
  const [first, setFirst] = useState('');
  const [bad, setBad] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [note, setNote] = useState('');
  const [lockAfter, setLockAfterState] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!isNativeApp()) return undefined;
    setInApp(true);
    setPinSet(hasPin());
    setFaceOn(hasPin() && faceLockEnabled());
    setLockAfterState(getLockAfter());
    biometricAvailable().then((ok) => alive && setFaceAvailable(ok));
    return () => {
      alive = false;
    };
  }, []);

  if (!inApp) return null;

  function reset(message = '') {
    setStep('idle');
    setFirst('');
    setBad(false);
    setNote(message);
    setResetKey((k) => k + 1);
  }

  async function onPin(pin) {
    setBad(false);
    // turning Face ID on: the PIN is typed once more so it can be kept behind the face / fingerprint (for signing in after a log out)
    if (step === 'face-pin') {
      if (!(await checkPin(pin))) {
        setBad(true);
        setResetKey((k) => k + 1);
        return;
      }
      setBusy(true);
      const ok = await verifyFace('Turn on Face ID unlock');
      if (!ok) {
        setBusy(false);
        reset('Not changed. The face or fingerprint was not recognised.');
        return;
      }
      const kept = await storeFacePin(user && user.id, pin);
      setBusy(false);
      setFaceLockEnabled(true);
      setFaceOn(true);
      reset(kept ? 'Face ID is on. It opens the app and signs you in after you log out. If it does not recognise you, type your PIN.' : 'Face ID unlock is on for opening the app. Signing in with it after a log out needs a newer version of the app; the PIN still works.');
      return;
    }
    if (step === 'old-change' || step === 'old-remove') {
      if (!(await checkPin(pin))) {
        setBad(true);
        setResetKey((k) => k + 1);
        return;
      }
      if (step === 'old-remove') {
        const device = pinDevice();
        if (device) removeDevicePin(device.deviceId).catch(() => {}); // the server forgets this phone's PIN sign-in too
        clearPin();
        setPinSet(false);
        setFaceOn(false);
        reset('PIN removed.');
      } else {
        setStep('new');
        setResetKey((k) => k + 1);
      }
      return;
    }
    if (step === 'new') {
      setFirst(pin);
      setStep('confirm');
      setResetKey((k) => k + 1);
      return;
    }
    if (step === 'confirm') {
      if (pin !== first) {
        setBad(true);
        setFirst('');
        setStep('new');
        setResetKey((k) => k + 1);
        return;
      }
      let result;
      try {
        result = await savePin(pin, user);
      } catch (err) {
        reset((err && err.message) || 'The PIN could not be saved on this phone.');
        return;
      }
      setPinSet(true);
      reset(
        result.signIn
          ? 'PIN is on. LogBase asks for it when you open the app, and after you log out you sign back in with it.'
          : 'PIN is on for locking the app on this phone. To sign in with it after logging out, set it once more while you are online.'
      );
    }
  }

  async function toggleFace() {
    setNote('');
    if (!faceOn) {
      setStep('face-pin');
      return;
    }
    setBusy(true);
    // turning it on or off both need the face / fingerprint, so a borrowed phone cannot change it
    const ok = await verifyFace(faceOn ? 'Turn off Face ID unlock' : 'Turn on Face ID unlock');
    setBusy(false);
    if (!ok) {
      setNote('Not changed. The face or fingerprint was not recognised.');
      return;
    }
    const next = !faceOn;
    setFaceLockEnabled(next);
    setFaceOn(next);
    setNote(next ? 'Face ID unlock is on. If it does not recognise you, type your PIN.' : 'Face ID unlock is off.');
  }

  const prompt = {
    'old-change': 'Type your current PIN',
    'old-remove': 'Type your current PIN to remove it',
    'face-pin': 'Type your PIN to turn on Face ID',
    new: bad ? 'The two PINs did not match. Choose a PIN again' : 'Choose a 4-digit PIN',
    confirm: 'Type the same PIN again',
  }[step];

  return (
    <div className={`${cardClass} mb-6 p-5`}>
      <h2 className="text-sm font-semibold text-gray-900">App lock</h2>
      <p className="mt-0.5 text-sm text-gray-500">Open LogBase with a 4-digit PIN instead of your password, and Face ID or fingerprint if you like. It asks when the app opens, when you come back to it, and when it is left untouched for a while. It also confirms sensitive actions like deleting products, returns, stock write-offs and price changes.</p>

      {step === 'idle' ? (
        <div className="mt-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900">4-digit PIN</p>
            <p className="text-xs text-gray-500">{pinSet ? 'On' : 'Off'}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {pinSet ? (
              <>
                <button type="button" onClick={() => setStep('old-change')} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition active:scale-95">
                  Change
                </button>
                <button type="button" onClick={() => setStep('old-remove')} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-red-600 transition active:scale-95">
                  Remove
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setStep('new')} className="rounded-lg bg-primary px-3.5 py-1.5 text-sm font-medium text-white transition active:scale-95">
                Set PIN
              </button>
            )}
          </div>
        </div>

        {pinSet && (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">Ask for the PIN</p>
              <p className="text-xs text-gray-500">After you leave the app. An app left open and untouched asks after the same time, at least 2 minutes.</p>
            </div>
            <select
              value={lockAfter}
              onChange={(e) => {
                const seconds = Number(e.target.value);
                setLockAfter(seconds);
                setLockAfterState(seconds);
              }}
              aria-label="Ask for the PIN"
              className="shrink-0 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
            >
              {LOCK_OPTIONS.map((o) => (
                <option key={o.seconds} value={o.seconds}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {faceAvailable && (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">Face ID or fingerprint</p>
              <p className="text-xs text-gray-500">{pinSet ? 'Open the app without typing the PIN.' : 'Set a PIN first, then you can add this.'}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={faceOn}
              aria-label="Face ID or fingerprint unlock"
              onClick={toggleFace}
              disabled={busy || !pinSet}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${faceOn ? 'bg-primary' : 'bg-gray-300'} disabled:opacity-50`}
            >
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${faceOn ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>
        )}
        </div>
      ) : (
        <div className="mt-5 flex flex-col items-center">
          <p className={`mb-5 text-sm font-medium ${bad ? 'text-red-600' : 'text-gray-800'}`}>{bad && (step === 'old-change' || step === 'old-remove' || step === 'face-pin') ? 'Wrong PIN. Try again' : prompt}</p>
          <PinPad onComplete={onPin} error={bad} resetKey={resetKey} />
          <button type="button" onClick={() => reset()} className="mt-6 text-sm font-medium text-gray-500 hover:text-gray-800">
            Cancel
          </button>
        </div>
      )}

      {note && <p className="mt-3 text-sm text-gray-600">{note}</p>}
    </div>
  );
}
