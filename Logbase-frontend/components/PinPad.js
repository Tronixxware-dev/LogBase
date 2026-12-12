'use client';

import { useEffect, useState } from 'react';
import { PIN_LENGTH } from '@/lib/appLock';

// Four dots and a number pad. Calls onComplete(pin) when the fourth digit is typed, then clears itself.
// Change `resetKey` to clear it from outside (after a wrong PIN, for example).
export default function PinPad({ onComplete, disabled = false, error = false, resetKey = 0, extra = null }) {
  const [digits, setDigits] = useState('');

  useEffect(() => {
    setDigits('');
  }, [resetKey]);

  function press(d) {
    if (disabled) return;
    setDigits((cur) => {
      if (cur.length >= PIN_LENGTH) return cur;
      const next = cur + d;
      if (next.length === PIN_LENGTH) {
        // let the fourth dot show before the answer
        setTimeout(() => {
          onComplete(next);
          setDigits('');
        }, 120);
      }
      return next;
    });
  }

  function back() {
    if (disabled) return;
    setDigits((cur) => cur.slice(0, -1));
  }

  const keyClass =
    'flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-2xl font-medium text-gray-900 transition active:scale-95 active:bg-gray-200 disabled:opacity-50';

  return (
    <div className="flex flex-col items-center">
      <div className={`mb-8 flex gap-4 ${error ? 'animate-pulse' : ''}`} aria-label={`${digits.length} of ${PIN_LENGTH} digits entered`}>
        {Array.from({ length: PIN_LENGTH }).map((_, i) => (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-full border-2 transition ${
              i < digits.length ? (error ? 'border-red-500 bg-red-500' : 'border-primary bg-primary') : error ? 'border-red-400' : 'border-gray-400'
            }`}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-6 gap-y-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} disabled={disabled} className={keyClass} aria-label={d}>
            {d}
          </button>
        ))}
        <div className="flex h-16 w-16 items-center justify-center">{extra}</div>
        <button type="button" onClick={() => press('0')} disabled={disabled} className={keyClass} aria-label="0">
          0
        </button>
        <button type="button" onClick={back} disabled={disabled} className="flex h-16 w-16 items-center justify-center rounded-full text-gray-600 transition active:scale-95 disabled:opacity-50" aria-label="Delete last digit">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" />
            <path d="m17 9-5 6m0-6 5 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}
