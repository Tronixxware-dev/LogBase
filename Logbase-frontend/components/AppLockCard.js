'use client';

import { useEffect, useState } from 'react';
import { biometricAvailable, appLockEnabled, setAppLockEnabled, verifyOwner } from '@/lib/appLock';
import { isNativeApp } from '@/lib/nativeApp';
import { cardClass } from '@/components/ui';

// "Lock the app" switch on the profile page. Only shown inside the store app, on a phone that can check a face or fingerprint
// (or has a screen lock), and in a build that has the biometric plugin.
export default function AppLockCard() {
  const [available, setAvailable] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    if (!isNativeApp()) return undefined;
    biometricAvailable().then((ok) => {
      if (!alive) return;
      setAvailable(ok);
      setOn(ok && appLockEnabled());
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!available) return null;

  async function toggle() {
    setNote('');
    setBusy(true);
    // turning it on or off both need the phone's check, so a borrowed phone cannot change it
    const ok = await verifyOwner(on ? 'Turn off the app lock' : 'Turn on the app lock');
    setBusy(false);
    if (!ok) {
      setNote('Not changed. The check did not pass.');
      return;
    }
    const next = !on;
    setAppLockEnabled(next);
    setOn(next);
    setNote(next ? 'App lock is on. LogBase will ask for your face, fingerprint or phone lock when you open it.' : 'App lock is off.');
  }

  return (
    <div className={`${cardClass} mb-6 p-5`}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-gray-900">App lock</h2>
          <p className="mt-0.5 text-sm text-gray-500">Ask for Face ID, fingerprint or your phone lock when LogBase opens on this phone.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="App lock"
          onClick={toggle}
          disabled={busy}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-primary' : 'bg-gray-300'} disabled:opacity-60`}
        >
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>
      {note && <p className="mt-3 text-sm text-gray-600">{note}</p>}
    </div>
  );
}
