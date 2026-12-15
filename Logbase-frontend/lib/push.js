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

// A short two-note chime for the app's own banner. The phone only lets a page make sound after the person has touched the screen once,
// so the first touch unlocks it.
let audio = null;
function unlockAudio() {
  try {
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio = new Ctx();
    }
    if (audio.state === 'suspended') audio.resume();
  } catch {
    // no sound: fine
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  window.addEventListener('touchend', unlockAudio, { once: true, passive: true });
}
export function playChime() {
  try {
    unlockAudio();
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    [[880, 0], [1318.5, 0.14]].forEach(([freq, at]) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + at);
      gain.gain.exponentialRampToValueAtTime(0.25, t + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.45);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t + at);
      osc.stop(t + at + 0.5);
    });
  } catch {
    // no sound: fine
  }
}

let listening = false;
let openLink = null;
let waiter = null; // connectPhone() waits here for the phone's token

const DEBUG_KEY = 'lb_push_debug';

// A few notes about what the phone did last (permission, token, whether the server saved it): shown on the Daily report page to find out why alerts do not arrive.
function note(key, value) {
  try {
    const all = JSON.parse(localStorage.getItem(DEBUG_KEY) || '{}');
    all[key] = `${value}`.slice(0, 200);
    all.at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    localStorage.setItem(DEBUG_KEY, JSON.stringify(all));
  } catch {
    // nothing to write it with: fine
  }
}

export function pushDebug() {
  try {
    return JSON.parse(localStorage.getItem(DEBUG_KEY) || '{}');
  } catch {
    return {};
  }
}

function finish(result) {
  if (waiter) {
    const w = waiter;
    waiter = null;
    w(result);
  }
}

// Listens for the phone's token and for taps on an alert. Safe to call again: the listeners are added once, but a phone that is allowed
// is asked for a fresh token every time (it can change, and the server must have it). `onOpen(link)` opens the page an alert is about.
export async function startPush(onOpen) {
  const p = plugin();
  if (onOpen) openLink = onOpen;
  if (!p) {
    note('plugin', 'missing');
    return;
  }
  note('plugin', 'present');
  try {
    if (!listening) {
      listening = true;
      await p.addListener('registration', async (token) => {
        const value = token && token.value;
        if (!value) return;
        note('token', `received (${value.length} characters)`);
        try {
          localStorage.setItem(TOKEN_KEY, value);
        } catch {
          // fine: the server still has it
        }
        try {
          await registerPushToken({ token: value, platform: platform() });
          note('server', 'saved');
          finish({ ok: true, message: 'This phone is now connected for alerts.' });
        } catch (err) {
          note('server', `failed: ${err && err.message ? err.message : 'unknown'}`);
          finish({ ok: false, message: `The phone has a token but LogBase could not save it (${err && err.message ? err.message : 'no answer'}).` });
        }
      });
      await p.addListener('registrationError', (err) => {
        const text = (err && (err.error || err.message)) || 'unknown';
        note('error', text);
        finish({ ok: false, message: `The phone could not get an alert token from Apple or Google: ${text}` });
      });
      // an alert that arrives while the app is open on screen: the phone does not show it, so the app shows its own banner
      await p.addListener('pushNotificationReceived', async (n) => {
        try {
          const link = n && n.data && n.data.link;
          // when the phone itself already showed the alert (kept in the notification bar), the app's banner would only double it
          try {
            await new Promise((r) => setTimeout(r, 500));
            const delivered = await p.getDeliveredNotifications();
            const list = (delivered && delivered.notifications) || [];
            if (list.some((x) => x && x.title === (n && n.title) && (x.body || '') === ((n && n.body) || ''))) return;
          } catch {
            // cannot tell: show the app's banner
          }
          playChime();
          window.dispatchEvent(new CustomEvent('lb-push-received', { detail: { title: n && n.title, body: n && n.body, link: typeof link === 'string' ? link : '' } }));
        } catch {
          // nothing to show it with: fine
        }
      });
      await p.addListener('pushNotificationActionPerformed', (action) => {
        const link = action && action.notification && action.notification.data && action.notification.data.link;
        if (typeof link === 'string' && link.startsWith('/') && openLink) openLink(link);
      });
    }
    const state = await pushPermission();
    note('permission', state);
    if (state === 'granted') await p.register();
  } catch (err) {
    listening = false;
    note('error', err && err.message ? err.message : 'start failed');
  }
}

// "Connect this phone" button: asks for permission if needed, asks for a token and waits (up to 12 seconds) to hear that the server saved it.
export async function connectPhone() {
  const p = plugin();
  if (!p) return { ok: false, message: 'This version of the app cannot get phone alerts. Update LogBase from the app store.' };
  await startPush();
  let state = await pushPermission();
  if (state !== 'granted') {
    state = await enablePush();
    if (state !== 'granted') return { ok: false, message: 'Alerts are not allowed for LogBase on this phone. Open the phone settings, find LogBase, and allow notifications.' };
  }
  return new Promise((resolve) => {
    waiter = resolve;
    const timer = setTimeout(() => {
      note('error', 'no token within 12 seconds');
      finish({ ok: false, message: 'The phone did not answer with an alert token within 12 seconds. This app build may be missing the push setup: see the details below.' });
    }, 12000);
    const done = waiter;
    waiter = (r) => {
      clearTimeout(timer);
      done(r);
    };
    p.register().catch((err) => finish({ ok: false, message: `Could not ask for a token: ${err && err.message ? err.message : 'unknown'}` }));
  });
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
