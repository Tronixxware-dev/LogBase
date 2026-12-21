'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { businessTypeOf, homePathFor } from '@/lib/businessTypes';

// A short "where do I tap?" tour for new users. It lights up one button at a time (the tabs, More, search, alerts...)
// and says what it is for. Nobody is forced through it: the first card asks, and "No thanks" (or Skip, or the Escape key)
// ends it for good on that phone. It can be started again from Video tutorials ("Show me around the app"), which
// sends the "logbase:start-tour" event this file listens for.
//
// It finds the buttons by what is on screen right now, so it works for every business type, for staff, in the store app
// (bottom tabs) and on the website (side menu on a computer, the menu button on a phone). A step whose button is not
// on screen is left out.

const DAY = 24 * 60 * 60 * 1000;
const NEW_FOR_DAYS = 30; // an account older than this is not "new": the tour does not offer itself (it can still be started by hand)
const PAD = 6;

const storeKey = (user) => `lbNavTour:${user?._id || user?.id || user?.email || 'me'}`;
function readFlag(user) {
  try { return localStorage.getItem(storeKey(user)); } catch { return null; }
}
function writeFlag(user, value) {
  try { localStorage.setItem(storeKey(user), value); } catch { /* private mode: the tour may show again next time */ }
}

function isVisible(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = window.getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
const find = (selector) => [...document.querySelectorAll(selector)].find(isVisible) || null;
// a link or button whose whole text is exactly this (the Overview's "Record sale", "Add product")
const findByText = (selector, text) =>
  [...document.querySelectorAll(selector)].find((el) => el.textContent.replace(/\s+/g, ' ').trim() === text && isVisible(el)) || null;
// the bars stay where they are; only things inside the page are scrolled into view
const isPinned = (el) => Boolean(el.closest('header, nav, aside'));

// the steps that can be shown on this screen, in the order a new person needs them
function buildSteps() {
  const steps = [];
  const add = (id, el, title, text) => el && steps.push({ id, el, title, text });

  // the two things to do first, on the Overview: add your products, then record a sale
  add('product', findByText('main a, main button', 'Add product'), 'Add a product', 'Start here. Add what you sell: its name, price, photo and how many you have.');
  add('record', findByText('main a, main button', 'Record sale'), 'Record a sale', 'Then, each time you sell something, tap here. LogBase takes it off your stock and adds it to today\'s sales.');
  // laundromats, tailors and repair workshops start with an order or a repair instead of a sale
  add('order', findByText('main a, main button', 'New order'), 'Take a new order', 'Tap here when a customer brings something in. LogBase keeps track of it until it is collected.');
  add('repair', findByText('main a, main button', 'Take in a repair'), 'Take in a repair', 'Tap here when a customer brings a device in. Write down the fault, the quote and any deposit.');

  const tabs = find('nav[aria-label="Main"]');
  if (tabs) {
    const names = [...tabs.querySelectorAll('li a')].map((a) => a.textContent.trim()).filter(Boolean);
    add(
      'tabs',
      tabs,
      'Your main pages',
      names.length
        ? `Tap ${names.join(', ')} to move around. The page you are on is highlighted.`
        : 'Tap these to move between your main pages. The page you are on is highlighted.'
    );
    const shopTab = [...tabs.querySelectorAll('li a')].find((a) => a.textContent.trim() === 'Online shop');
    add('shop', shopTab, 'Online shop', 'Share your shop link, and customers can see your products and order on WhatsApp.');
    add('more', find('nav[aria-label="Main"] li:last-child button'), 'More', 'Tap More for everything else: products, customers, reports, settings and your profile.');
  } else {
    add('sidebar', find('aside'), 'Your menu', 'Everything in LogBase is in this menu. Click a name to open that page.');
    add('menu', find('button[aria-label="Open menu"]'), 'Your menu', 'Tap here to open the menu. Every page in LogBase is in it.');
  }
  add('search', find('header button[aria-label="Search"]'), 'Search', 'Lost? Search for a product, a customer or a page name and jump straight to it.');
  add('bell', find('button[aria-label^="Alerts"]'), 'Alerts', 'Low stock, new orders and your daily report show up here.');
  add('watch', find('a[aria-label="Video tutorials"], button[aria-label="Watch how"]'), 'Watch how', 'Short videos that show you how to do things on this page.');
  return steps;
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Where the card goes: next to the lit-up button, never off the screen and never on top of the button.
// It tries below, above, to the right and to the left (the side with more room first) and takes the first that fits.
// `ring` is the lit-up area; w and h are the card's size.
function placeCard(ring, w, h, vw, vh) {
  const M = 12; // the card stays this far from the screen edges
  const G = 14; // and this far from the lit-up area (room for the arrow)
  const cx = (ring.left + ring.right) / 2;
  const cy = (ring.top + ring.bottom) / 2;
  const x = clamp(cx - w / 2, M, vw - w - M);
  const y = clamp(cy - h / 2, M, vh - h - M);
  const below = { side: 'below', left: x, top: ring.bottom + G, fits: ring.bottom + G + h <= vh - M };
  const above = { side: 'above', left: x, top: ring.top - G - h, fits: ring.top - G - h >= M };
  const right = { side: 'right', left: ring.right + G, top: y, fits: ring.right + G + w <= vw - M };
  const left = { side: 'left', left: ring.left - G - w, top: y, fits: ring.left - G - w >= M };
  const order = cy < vh / 2 ? [below, above, right, left] : [above, below, right, left];
  const pick = order.find((o) => o.fits);
  // nothing fits (a very small window): sit at the bottom of the screen, still fully visible
  if (!pick) return { side: 'none', left: x, top: Math.max(M, vh - h - M) };
  return pick;
}

export default function NavTour() {
  const pathname = usePathname();
  const { user } = useUser();
  const [phase, setPhase] = useState('off'); // off | ask | tour
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState(null); // where the lit-up button is on screen
  const nextRef = useRef(null);
  const cardRef = useRef(null);
  const [cardH, setCardH] = useState(190); // the card's real height, so it can be placed exactly
  const [win, setWin] = useState({ w: 360, h: 640 });

  const finish = useCallback((value) => {
    writeFlag(user, value);
    setPhase('off');
    setSteps([]);
    setIndex(0);
    setBox(null);
  }, [user]);

  const begin = useCallback(() => {
    const list = buildSteps();
    if (list.length === 0) return finish('done');
    setSteps(list);
    setIndex(0);
    setPhase('tour');
  }, [finish]);

  // offers itself once, on the first page the person lands on (the Overview, or the laundry / repair main page), to a new person who has not answered yet
  useEffect(() => {
    if (!user || phase !== 'off') return undefined;
    const here = pathname.replace(/\/$/, '');
    if (here !== '/dashboard' && here !== homePathFor(businessTypeOf(user))) return undefined;
    if (readFlag(user)) return undefined;
    const created = user.createdAt ? Date.parse(user.createdAt) : NaN;
    if (!Number.isNaN(created) && Date.now() - created > NEW_FOR_DAYS * DAY) return undefined;
    const t = setTimeout(() => {
      // wait for the opening animation, and do not appear on top of a lock screen or a pop-up
      if (document.documentElement.hasAttribute('data-intro')) return;
      if (buildSteps().length > 0) setPhase('ask');
    }, 1800);
    return () => clearTimeout(t);
  }, [user, pathname, phase]);

  // "Show me around the app" (Video tutorials page) starts it by hand, on any page
  useEffect(() => {
    const start = () => begin();
    window.addEventListener('logbase:start-tour', start);
    return () => window.removeEventListener('logbase:start-tour', start);
  }, [begin]);

  // keep the light on the button, also when the screen turns or the keyboard moves things
  const step = phase === 'tour' ? steps[index] : null;
  useEffect(() => {
    if (!step) return undefined;
    if (!isPinned(step.el)) step.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const measure = () => {
      if (!document.contains(step.el) || !isVisible(step.el)) { setBox(null); return; }
      const r = step.el.getBoundingClientRect();
      const next = { left: r.left, top: r.top, width: r.width, height: r.height };
      // keep the same object when nothing moved, so the screen is not redrawn every time it is measured
      setBox((old) => (old && old.left === next.left && old.top === next.top && old.width === next.width && old.height === next.height ? old : next));
    };
    measure();
    const timer = setInterval(measure, 350);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  // the card's height and the window's size, measured before the screen is painted
  useLayoutEffect(() => {
    if (phase !== 'tour') return;
    const h = cardRef.current ? cardRef.current.getBoundingClientRect().height : 0;
    if (h && Math.abs(h - cardH) > 0.5) setCardH(h);
    if (win.w !== window.innerWidth || win.h !== window.innerHeight) setWin({ w: window.innerWidth, h: window.innerHeight });
  }, [phase, index, box, cardH, win.w, win.h]);
  // turning the phone or resizing the window moves everything: place the card again
  useEffect(() => {
    if (phase !== 'tour') return undefined;
    const onResize = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [phase]);

  // Escape closes it; the main button gets the focus so Enter moves on
  useEffect(() => {
    if (phase === 'off') return undefined;
    const onKey = (e) => e.key === 'Escape' && finish(phase === 'ask' ? 'declined' : 'skipped');
    window.addEventListener('keydown', onKey);
    if (nextRef.current) nextRef.current.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, index, finish]);

  if (phase === 'off') return null;

  const firstName = String(user?.name || '').trim().split(/\s+/)[0];
  const cardBase = 'rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl';

  const style = (
    <style>{`@keyframes lbTourPulse{0%,100%{box-shadow:0 0 0 9999px rgba(15,23,42,.62),0 0 0 0 rgba(45,212,191,.7)}50%{box-shadow:0 0 0 9999px rgba(15,23,42,.62),0 0 0 8px rgba(45,212,191,0)}}`}</style>
  );

  if (phase === 'ask') {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-gray-900/60 px-6 print:hidden" role="dialog" aria-modal="true" aria-label="Quick tour">
        <div className={`${cardBase} animate-pop-in w-full max-w-sm text-center`}>
          <p className="text-lg font-semibold text-gray-900">{firstName ? `Welcome to LogBase, ${firstName}` : 'Welcome to LogBase'}</p>
          <p className="mt-2 text-sm text-gray-500">Want a quick look at where to tap? It takes about 30 seconds.</p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              ref={nextRef}
              type="button"
              onClick={begin}
              className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition active:scale-[0.98]"
            >
              Show me around
            </button>
            <button
              type="button"
              onClick={() => finish('declined')}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-gray-500 transition hover:bg-gray-100 active:scale-[0.98]"
            >
              No thanks
            </button>
          </div>
          <p className="mt-3 text-xs text-gray-400">You can start it any time from Video tutorials.</p>
        </div>
      </div>
    );
  }

  // the tour itself
  const last = index === steps.length - 1;
  const vw = win.w;
  const vh = win.h;
  const width = Math.min(320, vw - 24);
  let place = { left: 12, top: Math.max(12, vh - cardH - 24) };
  let arrow = null;
  let ring = null;
  if (box) {
    // the lit-up frame is a little bigger than the button, but never runs past the edge of the screen (the side menu touches it)
    const area = {
      left: Math.max(0, box.left - PAD),
      top: Math.max(0, box.top - PAD),
      right: Math.min(vw, box.left + box.width + PAD),
      bottom: Math.min(vh, box.top + box.height + PAD),
    };
    ring = { left: area.left, top: area.top, width: area.right - area.left, height: area.bottom - area.top };
    const spot = placeCard(area, width, cardH, vw, vh);
    place = { left: spot.left, top: spot.top };
    const cx = (area.left + area.right) / 2;
    const cy = (area.top + area.bottom) / 2;
    if (spot.side === 'below') arrow = { side: 'below', pos: clamp(cx - spot.left - 7, 18, width - 32) };
    else if (spot.side === 'above') arrow = { side: 'above', pos: clamp(cx - spot.left - 7, 18, width - 32) };
    else if (spot.side === 'right') arrow = { side: 'right', pos: clamp(cy - spot.top - 7, 18, cardH - 32) };
    else if (spot.side === 'left') arrow = { side: 'left', pos: clamp(cy - spot.top - 7, 18, cardH - 32) };
  }

  return (
    <div className="fixed inset-0 z-[200] print:hidden" role="dialog" aria-modal="true" aria-label="Where to tap">
      {style}
      {/* catches taps, so nothing underneath is pressed by mistake while the tour is open */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {ring ? (
        <div
          className="pointer-events-none absolute rounded-2xl transition-all duration-300"
          style={{ ...ring, animation: 'lbTourPulse 1.6s ease-in-out infinite', outline: '2px solid #2dd4bf' }}
          aria-hidden="true"
        />
      ) : (
        <div className="absolute inset-0 bg-gray-900/60" aria-hidden="true" />
      )}
      <div ref={cardRef} className={`${cardBase} absolute`} style={{ width, ...place }} aria-live="polite">
        {arrow && (
          <span
            className="absolute h-3.5 w-3.5 rotate-45 border-gray-200 bg-white"
            style={
              arrow.side === 'below' ? { top: -8, left: arrow.pos, borderLeftWidth: 1, borderTopWidth: 1 }
              : arrow.side === 'above' ? { bottom: -8, left: arrow.pos, borderRightWidth: 1, borderBottomWidth: 1 }
              : arrow.side === 'right' ? { left: -8, top: arrow.pos, borderLeftWidth: 1, borderBottomWidth: 1 }
              : { right: -8, top: arrow.pos, borderRightWidth: 1, borderTopWidth: 1 }
            }
            aria-hidden="true"
          />
        )}
        <p className="text-xs font-medium text-gray-400">{`${index + 1} of ${steps.length}`}</p>
        <p className="mt-1 text-base font-semibold text-gray-900">{step.title}</p>
        <p className="mt-1 text-sm text-gray-500">{step.text}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={() => finish('skipped')} className="rounded-lg px-2 py-1.5 text-sm font-medium text-gray-400 transition hover:text-gray-700">
            Skip
          </button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex((i) => i - 1)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition active:scale-[0.98]">
                Back
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => (last ? finish('done') : setIndex((i) => i + 1))}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-xs transition active:scale-[0.98]"
            >
              {last ? 'Got it' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
