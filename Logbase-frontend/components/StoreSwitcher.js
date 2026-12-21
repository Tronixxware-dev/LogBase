'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icons';
import { useShops } from '@/lib/shops';
import { useUser } from '@/components/UserProvider';
import { businessTypeOf, hasFeature } from '@/lib/businessTypes';

// "Store: Ikeja" in the top bar: which store this person is working in. Only shown when the business has more than one store.
// Sales, purchases and stock changes are recorded in this store, and lists show its stock.
// On phones (below sm) it is just the store icon and an arrow, so the page name in the bar keeps its room.
export default function StoreSwitcher() {
  const { user } = useUser();
  const { shops, active, multiple, switchTo } = useShops();
  const [open, setOpen] = useState(false);
  // where the list sits, worked out each time it opens so it never runs off the edge of a small screen
  const [place, setPlace] = useState(null);
  const box = useRef(null);

  const toggle = () => {
    if (!open && box.current) {
      const r = box.current.getBoundingClientRect();
      const vw = window.innerWidth;
      const gap = 12;
      const width = Math.min(256, vw - gap * 2);
      // line the list up with the right edge of the button, then pull it back inside the screen
      const left = Math.max(gap, Math.min(r.right - width, vw - width - gap));
      setPlace({ left: left - r.left, width });
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  if (!hasFeature(businessTypeOf(user), 'products') || !multiple || !active) return null;

  return (
    <div className="relative min-w-0 shrink-0" ref={box}>
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Store: ${active.name}. Change store`}
        title={active.name}
        className="flex h-10 w-10 min-w-0 items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-0 text-sm text-gray-700 shadow-xs transition hover:border-gray-300 hover:shadow-sm sm:w-full sm:max-w-[15rem] sm:justify-start sm:gap-2 sm:px-3"
      >
        <Icon name="store" className="h-4 w-4 shrink-0 text-primary" />
        <span className="hidden text-gray-400 sm:inline">Store:</span>
        <span className="hidden truncate font-medium text-gray-900 sm:block">{active.name}</span>
        <Icon name="chevron" className={`h-3 w-3 shrink-0 text-gray-400 transition-transform sm:h-4 sm:w-4 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Choose a store"
          style={place ? { left: place.left, width: place.width } : undefined}
          className="animate-pop-in absolute z-50 mt-2 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
        >
          {shops.map((s) => {
            const selected = s._id === active._id;
            return (
              <li key={s._id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => (selected ? setOpen(false) : switchTo(s))}
                  className={`flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                    selected ? 'bg-primary/10 text-primary' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Icon name={selected ? 'check' : 'store'} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.name}</span>
                    {s.address && <span className="block truncate text-xs text-gray-400">{s.address}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
