'use client';

import { useEffect, useRef, useState } from 'react';
import PinPad from '@/components/PinPad';
import { checkPin } from '@/lib/appLock';
import { registerPinHost } from '@/lib/pinGuard';

const TRIES = 3;

// The pop-up behind lib/pinGuard.js: "Enter your PIN to ..." with the number pad. Mounted once in the dashboard layout.
export default function PinConfirmHost() {
  const [ask, setAsk] = useState(null); // { reason }
  const [wrong, setWrong] = useState(false);
  const [tries, setTries] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const resolver = useRef(null);

  useEffect(
    () =>
      registerPinHost(
        (reason) =>
          new Promise((resolve) => {
            // a second question while one is open: the first one is cancelled
            if (resolver.current) resolver.current(false);
            resolver.current = resolve;
            setWrong(false);
            setTries(0);
            setResetKey((k) => k + 1);
            setAsk({ reason });
          })
      ),
    []
  );

  function finish(ok) {
    const done = resolver.current;
    resolver.current = null;
    setAsk(null);
    if (done) done(ok);
  }

  async function onPin(pin) {
    if (await checkPin(pin)) {
      finish(true);
      return;
    }
    const used = tries + 1;
    setTries(used);
    setWrong(true);
    setResetKey((k) => k + 1);
    if (used >= TRIES) finish(false);
  }

  if (!ask) return null;
  const left = TRIES - tries;

  return (
    <div className="fixed inset-0 z-[1100] flex flex-col items-center justify-center bg-white px-6 text-center" role="dialog" aria-modal="true" aria-label="Enter your PIN">
      <h1 className="text-xl font-semibold text-gray-900">Enter your PIN</h1>
      <p className={`mt-1 mb-8 max-w-xs text-sm ${wrong ? 'text-red-600' : 'text-gray-500'}`}>{wrong ? `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.` : `To ${ask.reason}.`}</p>
      <PinPad onComplete={onPin} error={wrong} resetKey={resetKey} />
      <button type="button" onClick={() => finish(false)} className="mt-8 text-sm font-medium text-gray-500 hover:text-gray-800">
        Cancel
      </button>
    </div>
  );
}
