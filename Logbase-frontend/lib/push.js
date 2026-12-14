// Phone alerts inside the store apps (Android and iPhone). The website has none of this: the plugin is only there in the app.
// The phone gives the app a token, the app gives it to the server, and the server uses it to send the same alerts the bell shows.

import { registerPushToken, removePushToken } from '@/lib/api';

const TOKEN_KEY = 'lb_push_token';
const DISMISS_KEY = 'lb_push_prompt_dismissed';
const AUTO_KEY = 'lb_push_auto_asked';

function plugin() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  const p = cap && cap.Plugins && cap.Plugins.PushNotifications;
  return p && typeof p.register === 'function' ? p : null;
}

function platform() {
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  return cap && typeof cap.getPlatform === 'function' ? cap.getPlatform() : '';
}

export function pushAvailable() {
  return Boolean(plugin());
}

// 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'unavailable'
export async function pushPermission() {
  const p = plugin();
  if (!p) return 'unavailable';
  try {
    const result = await p.checkPermissions();
    return (result && result.receive) || 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export function promptDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissPrompt() {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // nothing to remember it with: it may be asked again
  }
}

// Alerts are on by default: the phone's own permission question is shown once, automatically, the first time
// someone is signed in. After that (or if they said no) it is left alone: they can change it in the phone's settings.
export function autoAsked() {
  try {
    return localStorage.getItem(AUTO_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAutoAsked() {
  try {
    localStorage.setItem(AUTO_KEY, '1');
  } catch {
    // nothing to remember it with: it may be asked again next time
  }
}

let listening = false;

// Listens for the phone's token and for taps on an alert. Safe to call again. `onOpen(link)` opens the page an alert is about.
export async function startPush(onOpen) {
  const p = plugin();
  if (!p || listening) return;
  listening = true;
  try {
    await p.addListener('registration', (token) => {
      const value = token && token.value;
      if (!value) return;
      try {
        localStorage.setItem(TOKEN_KEY, value);
      } catch {
        // fine: the server still has it
      }
      registerPushToken({ token: value, platform: platform() }).catch(() => {});
    });
    await p.addListener('registrationError', () => {});
    await p.addListener('pushNotificationActionPerformed', (action) => {
      const link = action && action.notification && action.notification.data && action.notification.data.link;
      if (typeof link === 'string' && link.startsWith('/') && onOpen) onOpen(link);
    });
    // already allowed before: get a fresh token (it can change) and tell the server
    if ((await pushPermission()) === 'granted') await p.register();
  } catch {
    listening = false;
  }
}

// Asks the phone for permission (the phone shows its own question), then signs this phone up. Returns the permission result.
export async function enablePush() {
  const p = plugin();
  if (!p) return 'unavailable';
  try {
    let state = await pushPermission();
    if (state !== 'granted') {
      const result = await p.requestPermissions();
      state = (result && result.receive) || 'denied';
    }
    if (state === 'granted') await p.register();
    return state;
  } catch {
    return 'denied';
  }
}

// Signing out: this phone stops getting this person's alerts.
export async function stopPush() {
  let token = '';
  try {
    token = localStorage.getItem(TOKEN_KEY) || '';
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // nothing saved
  }
  if (token) await removePushToken(token).catch(() => {});
}
