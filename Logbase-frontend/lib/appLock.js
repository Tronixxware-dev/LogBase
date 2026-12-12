// App lock: inside the store apps, ask for a 4-digit PIN and / or Face ID / fingerprint (or the phone's screen lock) when the app
// opens or comes back from the background. It is the owner's choice (profile page) and stays on this phone only.
//
// The PIN is kept on the phone as a salted hash (never the digits). Face ID / fingerprint comes from the native plugin
// @capgo/capacitor-native-biometric, which the website finds at runtime: an older store build that does not have the plugin simply
// never offers Face ID, but the PIN works everywhere.

const FLAG = 'logbase_app_lock'; // Face ID / fingerprint is on
const PIN_KEY = 'logbase_app_pin'; // "salt:hash" of the 4-digit PIN
export const PIN_LENGTH = 4;
export const MAX_PIN_TRIES = 5;
export const LOCK_AFTER_MS = 30 * 1000; // coming back within 30 seconds does not ask again

function plugin() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  if (!cap) return null;
  try {
    if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('NativeBiometric')) return null;
  } catch {
    return null;
  }
  return (cap.Plugins && cap.Plugins.NativeBiometric) || null;
}

// can this phone check a face / fingerprint / screen lock at all?
export async function biometricAvailable() {
  const p = plugin();
  if (!p) return false;
  try {
    const r = await p.isAvailable({ useFallback: true });
    return Boolean(r && r.isAvailable);
  } catch {
    return false;
  }
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ---- Face ID / fingerprint switch ----
export function faceLockEnabled() {
  return read(FLAG) === '1';
}

export function setFaceLockEnabled(on) {
  try {
    if (on) localStorage.setItem(FLAG, '1');
    else localStorage.removeItem(FLAG);
  } catch {
    // storage blocked: the lock cannot be saved
  }
}

// ---- the PIN ----
export function hasPin() {
  return Boolean(read(PIN_KEY));
}

async function digest(text) {
  try {
    if (window.crypto && window.crypto.subtle) {
      const bytes = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fall through to the simple hash below
  }
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `s${h}`;
}

function newSalt() {
  try {
    const a = new Uint8Array(8);
    window.crypto.getRandomValues(a);
    return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }
}

export async function setPin(pin) {
  if (!/^\d{4}$/.test(pin)) return false;
  const salt = newSalt();
  const hash = await digest(`${salt}:${pin}`);
  try {
    localStorage.setItem(PIN_KEY, `${salt}:${hash}`);
    return true;
  } catch {
    return false;
  }
}

export async function checkPin(pin) {
  const stored = read(PIN_KEY);
  if (!stored) return true;
  const at = stored.indexOf(':');
  const salt = stored.slice(0, at);
  const hash = stored.slice(at + 1);
  return (await digest(`${salt}:${pin}`)) === hash;
}

export function clearPin() {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {
    // nothing to do
  }
}

// forget the whole lock (used when someone logs out of this phone)
export function clearAppLock() {
  clearPin();
  setFaceLockEnabled(false);
}

// the lock is on when there is a PIN or Face ID is switched on
export function appLockEnabled() {
  return hasPin() || faceLockEnabled();
}

// asks the phone; true when the person passed, false when they cancelled or failed
export async function verifyOwner(reason = 'Unlock LogBase') {
  const p = plugin();
  if (!p) return true; // no plugin: never lock anyone out
  try {
    await p.verifyIdentity({ reason, title: 'LogBase', subtitle: reason, useFallback: true, maxAttempts: 5 });
    return true;
  } catch {
    return false;
  }
}

// the old name, kept so nothing else breaks
export const setAppLockEnabled = setFaceLockEnabled;
