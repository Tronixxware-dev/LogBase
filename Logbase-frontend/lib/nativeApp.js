// LogBase also runs inside the Android / iPhone store apps (a thin wrapper around this website).
// The wrapper adds "LogBaseApp" to the browser's name, which is how the website knows it is inside the app.
// Both store apps are "consumption only": people register and pay for a plan on the website (mylogbase.com), then log in
// to the app and get what their plan includes. The app sells nothing, so inside it the plans, prices and Pay buttons are
// not shown. Everything else works the same.
//
// Google Play Billing for Android is built (lib/googleBilling.js, utils/googlePlay.js on the server) but switched off.
// To sell plans inside the Android app, set ANDROID_PLAY_BILLING to true, add the @capgo/native-purchases plugin to
// Logbase-mobile and set up the subscriptions in Google Play Console.

import { useSyncExternalStore } from 'react';

const ANDROID_PLAY_BILLING = false;

export const NATIVE_APP_MARKER = 'LogBaseApp';

// true only inside the store app (always false on the server and in a normal browser)
export function isNativeApp() {
  return typeof navigator !== 'undefined' && String(navigator.userAgent || '').includes(NATIVE_APP_MARKER);
}

const subscribe = () => () => {};

// the same, for a screen: the first paint on the server says "no", then the app says "yes" without a hydration warning
export function useNativeApp() {
  return useSyncExternalStore(subscribe, isNativeApp, () => false);
}

// true only inside the Android store app
export function isAndroidApp() {
  if (!isNativeApp()) return false;
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (cap && typeof cap.getPlatform === 'function') return cap.getPlatform() === 'android';
  return /Android/i.test(String(navigator.userAgent || ''));
}

export function useAndroidApp() {
  return useSyncExternalStore(subscribe, isAndroidApp, () => false);
}

// true where plans and Pay buttons must stay hidden: inside the store app, except on Android where Google Play Billing sells them
export function isPlansHidden() {
  return isNativeApp() && !(ANDROID_PLAY_BILLING && isAndroidApp());
}

// The server's "your plan does not allow this" answers (402) tell people to upgrade on the Billing page. Inside the store app there is no Billing
// page and no buying (see above), so the same answer is shown without the upgrade instructions: what the limit is, and that the plan is kept
// on the person's LogBase account.
export function inAppPlanMessage(message) {
  // (sentence by sentence, without a look-behind: older iPhones cannot read one)
  const kept = (String(message || '').match(/[^.!?]+[.!?]*/g) || [])
    .map((x) => x.trim())
    .filter((x) => x && !/billing page|upgrade|choose a plan|renew|pay for/i.test(x));
  const base = kept.join(' ').trim() || 'This is more than your current plan allows.';
  return `${base} Your plan is managed on your LogBase account.`;
}

// "Plans & pricing" inside the store apps: shows what each plan includes and costs, and a button that opens the LogBase website in the
// phone's own browser to finish the payment there (the app itself takes no payment and shows no web address).
// Set a platform to false to switch it off for that store app (plans then go back to being information only: no prices, no button).
// Apple and Google both have rules about pointing people to payment outside the app, so check them before each store update.
const PLANS_ON_WEB = { android: true, ios: true };

export function plansOnWebEnabled() {
  if (!isNativeApp() || !isPlansHidden()) return false;
  return isAndroidApp() ? PLANS_ON_WEB.android : PLANS_ON_WEB.ios;
}

export function usePlansOnWeb() {
  return useSyncExternalStore(subscribe, plansOnWebEnabled, () => false);
}

// Opens the website's Billing page in the phone's own browser (the person signs in there with the same account).
export function openPlansOnWeb() {
  if (typeof window === 'undefined') return;
  window.open(`${window.location.origin}/dashboard/billing`, '_blank', 'noopener,noreferrer');
}

export function usePlansHidden() {
  return useSyncExternalStore(subscribe, isPlansHidden, () => false);
}

// true when the website was added to the home screen and opens without the browser bar (no browser back button there)
export function isStandalone() {
  if (typeof window === 'undefined') return false;
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

export function useStandalone() {
  return useSyncExternalStore(subscribe, isStandalone, () => false);
}
