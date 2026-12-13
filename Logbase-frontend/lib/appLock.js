// App lock: inside the store apps, ask for a 4-digit PIN, or Face ID / fingerprint, when the app opens or comes back from the background.
// It is the owner's choice (profile page) and stays on this phone only.
//
// The PIN is kept on the phone as a salted hash (never the digits). It is the lock: Face ID / fingerprint is only a quicker way in
// that the owner can add on top of it (so a PIN has to be set first). The phone's own passcode is NOT used: if the face or finger is not
// recognised, the person types the PIN. Face ID / fingerprint comes from the native plugin @capgo/capacitor-native-biometric, which the
// website finds at runtime: an older store build that does not have it simply never offers Face ID, and the PIN works everywhere.

const PIN_KEY = 'logbase_app_pin'; // "salt:hash" of the 4-digit PIN
const FACE_KEY = 'logbase_app_lock'; // Face ID / fingerprint is switched on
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

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ---- Face ID / fingerprint (never the phone passcode: useFallback is false) ----

// can this phone check a face or fingerprint? (a phone with only a passcode says no)
export async function biometricAvailable() {
  const p = plugin();
  if (!p) return false;
  try {
    const r = await p.isAvailable({ useFallback: false });
    return Boolean(r && r.isAvailable);
  } catch {
    return false;
  }
}

export function faceLockEnabled() {
  return read(FACE_KEY) === '1';
}

export function setFaceLockEnabled(on) {
  try {
    if (on) localStorage.setItem(FACE_KEY, '1');
    else localStorage.removeItem(FACE_KEY);
  } catch {
    // storage blocked: the choice cannot be saved
  }
}

// asks the phone for the face / fingerprint; true when it was recognised, false when it was not or was cancelled
export async function verifyFace(reason = 'Unlock LogBase') {
  const p = plugin();
  if (!p) return false;
  try {
    await p.verifyIdentity({ reason, title: 'LogBase', subtitle: reason, useFallback: false, maxAttempts: 3, negativeButtonText: 'Use PIN' });
    return true;
  } catch {
    return false;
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

// removing the PIN removes the lock, so Face ID (which sits on top of it) goes too
export function clearPin() {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {
    // nothing to do
  }
  setFaceLockEnabled(false);
}

// forget the whole lock (used when someone logs out of this phone)
export function clearAppLock() {
  clearPin();
  try {
    sessionStorage.removeItem('lb_unlocked');
  } catch {
    // nothing to clear
  }
}

// the lock is on when a PIN is set
export function appLockEnabled() {
  return hasPin();
}
