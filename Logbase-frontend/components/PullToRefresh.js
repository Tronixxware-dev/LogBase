'use client';

import { useEffect, useState } from 'react';
import { isNativeApp, isStandalone } from '@/lib/nativeApp';

const TRIGGER = 56; // how far the circle must come down (in pixels) before letting go refreshes
const MAX = 90;

// true when the finger started on something that scrolls by itself (a list in a box, a pop-up...): that one keeps its own scroll
function insideScroller(el) {
  while (el && el !== document.body && el !== document.documentElement) {
    const s = window.getComputedStyle(el);
    if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true;
    el = el.parentElement;
  }
  return false;
}

// Pull the page down from the very top to refresh it, like any phone app. Only in the store app and in the website added to the home screen.
export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!(isNativeApp() || isStandalone())) return undefined;
    let startY = 0;
    let startX = 0;
    let tracking = false;
    let dist = 0;
    let busy = false;

    function onStart(e) {
      tracking = false;
      dist = 0;
      if (busy || e.touches.length !== 1 || window.scrollY > 0) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (insideScroller(e.target)) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      tracking = true;
    }

    function onMove(e) {
      if (!tracking) return;
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (window.scrollY > 0 || dy < -4 || (dx > dy && dx > 12)) {
        tracking = false;
        dist = 0;
        setPull(0);
        return;
      }
      if (dy <= 0) return;
      dist = Math.min(MAX, dy * 0.5);
      setPull(dist);
    }

    function onEnd() {
      if (!tracking) return;
      tracking = false;
      if (dist >= TRIGGER) {
        busy = true;
        setRefreshing(true);
        setPull(TRIGGER);
        // the page that opens again after a pull shows a white loading screen (the black one is for opening the app)
        try {
          sessionStorage.setItem('lb_pull_refresh', '1');
        } catch {
          /* fine: it just shows the usual one */
        }
        setTimeout(() => window.location.reload(), 300);
      } else {
        setPull(0);
      }
      dist = 0;
    }

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  if (pull <= 0 && !refreshing) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 z-[25] flex justify-center"
      style={{ top: 'calc(var(--safe-top, 0px) + 4rem)' }}
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-primary shadow-md"
        style={{ transform: `translateY(${pull - 44}px)`, opacity: Math.min(1, pull / 36), transition: refreshing ? 'transform .2s' : 'none' }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={refreshing ? 'animate-spin' : ''}
          style={refreshing ? undefined : { transform: `rotate(${Math.min(180, pull * 3.2)}deg)` }}
        >
          <path d="M12 5v14" />
          <path d="m6 13 6 6 6-6" />
        </svg>
      </div>
    </div>
  );
}
