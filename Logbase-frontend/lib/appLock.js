// App lock: inside the store apps, ask for a 4-digit PIN, or Face ID / fingerprint, when the app opens or comes back from the background.
// It is the owner's choice (profile page) and stays on this phone only.
//
// The PIN is kept on the phone as a salted hash (never the digits). It is the lock: Face ID / fingerprint is only a quicker way in
// that the owner can add on top of it (so a PIN has to be set first). The phone's own passcode is NOT used: if the face or finger is not
// recognised, the person types the PIN. Face ID / fingerprint comes from the native plugin @capgo/capacitor-native-biometric, which the
// website finds at runtime: an older store build that does not have it simply never offers Face ID, and the PIN works everywhere.

const PIN_KEY = 'logbase_app_pin'; // "salt:hash" of the 4-digit PIN
const FACE_KEY = 'logbase_app_lock'; // Face ID / fingerprint is switched on
const OWNER_KEY = 'logbase_app_pin_owner'; // whose PIN it is (the account that set it)
const DEVICE_KEY = 'logbase_pin_device'; // this phone's PIN sign-in: { userId, name, photoUrl, deviceId, secret }
const SETUP_KEY = 'logbase_pin_setup'; // "ask to create a PIN" (set right after a password sign-in in the app)
const VAULT_KEY = 'logbase_pin_vault'; // the PINs of OTHER accounts that used this phone: { userId: { pin, device } } (see switchAccount)
const SKIP_KEY = 'logbase_pin_skipped'; // the person tapped "Skip for now": do not ask again at every sign-in (they can still make one on the Profile page)
export const PIN_LENGTH = 4;
export const MAX_PIN_TRIES = 5;

// How long the app may be left (closed to the background, or open but untouched) before it asks for the PIN again.
// The owner picks it on the Profile page; it stays on this phone. The default is 6 minutes: leave the app (or leave it untouched) for 6 minutes and it asks for the PIN again.
const LOCK_AFTER_KEY = 'logbase_lock_after'; // seconds
export const LOCK_OPTIONS = [
  { seconds: 0, label: 'Right away' },
  { seconds: 30, label: 'After 30 seconds' },
  { seconds: 60, label: 'After 1 minute' },
  { seconds: 300, label: 'After 5 minutes' },
  { seconds: 360, label: 'After 6 minutes' },
  { seconds: 900, label: 'After 15 minutes' },
  { seconds: 1800, label: 'After 30 minutes' },
  { seconds: 3600, label: 'After 1 hour' },
];
const DEFAULT_LOCK_SECONDS = 360; // used until the person picks something else
export const MIN_IDLE_SECONDS = 120; // an open app is never locked while it is being used, so at least 2 minutes untouched

export function getLockAfter() {
  const saved = read(LOCK_AFTER_KEY);
  if (saved === null) return DEFAULT_LOCK_SECONDS;
  const n = Number(saved);
  return LOCK_OPTIONS.some((o) => o.seconds === n) ? n : DEFAULT_LOCK_SECONDS;
}

export function setLockAfter(seconds) {
  try {
    localStorage.setItem(LOCK_AFTER_KEY, String(seconds));
  } catch {
    // storage blocked: the choice cannot be saved
  }
}

// leaving the app and coming back after at least this long asks for the PIN
export function lockAfterMs() {
  return getLockAfter() * 1000;
}

// leaving the app open but untouched for this long asks for the PIN
export function idleLockMs() {
  return Math.max(getLockAfter(), MIN_IDLE_SECONDS) * 1000;
}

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
  if (!on) forgetFacePin();
}

// ---- Face ID / fingerprint to SIGN IN after logging out ----
// The PIN is kept in the phone's secure storage (iPhone Keychain / Android Keystore), locked by the face or fingerprint: it only
// comes out after a live face / fingerprint check. The login screen then signs in with it exactly as if it had been typed.
// Needs a recent native plugin: an older store build just never offers it (the PIN keypad is always there).
const FACE_SERVER = 'com.mylogbase.app.pinlogin';
const ACCESS_BIOMETRY_ANY = 2; // survives a new fingerprint being added

export function faceSignInSupported() {
  const p = plugin();
  return Boolean(p && typeof p.getSecureCredentials === 'function' && typeof p.setCredentials === 'function');
}

// keeps the PIN behind the face / fingerprint; false when this phone or build cannot
export async function storeFacePin(userId, pin) {
  const p = plugin();
  if (!p || !faceSignInSupported() || !userId || !/^\d{4}$/.test(pin)) return false;
  try {
    await p.setCredentials({ username: String(userId), password: pin, server: FACE_SERVER, accessControl: ACCESS_BIOMETRY_ANY });
    return true;
  } catch {
    return false;
  }
}

// shows the face / fingerprint check and returns the PIN, or '' when it was not recognised or cancelled
export async function readFacePin(userId) {
  const p = plugin();
  if (!p || !faceSignInSupported()) return '';
  try {
    const c = await p.getSecureCredentials({ server: FACE_SERVER, reason: 'Sign in to LogBase', title: 'LogBase', subtitle: 'Sign in to LogBase' });
    return c && String(c.username) === String(userId) && /^\d{4}$/.test(c.password || '') ? c.password : '';
  } catch {
    return '';
  }
}

// can the login screen offer Face ID for this account? (it was turned on, a PIN was stored behind it, and the phone can do it)
export async function faceSignInReady(userId) {
  const p = plugin();
  if (!p || !userId || !faceLockEnabled() || !faceSignInSupported() || !(await biometricAvailable())) return false;
  try {
    const r = await p.isCredentialsSaved({ server: FACE_SERVER });
    return Boolean(r && r.isSaved);
  } catch {
    return false;
  }
}

export function forgetFacePin() {
  const p = plugin();
  if (!p || typeof p.deleteCredentials !== 'function') return;
  try {
    Promise.resolve(p.deleteCredentials({ server: FACE_SERVER })).catch(() => {});
  } catch {
    // nothing stored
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

export async function setPin(pin, ownerId) {
  if (!/^\d{4}$/.test(pin)) return false;
  const salt = newSalt();
  const hash = await digest(`${salt}:${pin}`);
  try {
    localStorage.setItem(PIN_KEY, `${salt}:${hash}`);
    if (ownerId) localStorage.setItem(OWNER_KEY, String(ownerId));
    localStorage.removeItem(SKIP_KEY); // a PIN exists now, so a later removal asks again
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

// ---- PIN sign-in on this phone (see utils / controllers/devicePinController.js on the server) ----
// After a password sign-in the person creates a PIN. The phone then remembers who they are and a secret the server made for it,
// so after "Log out" the app opens on a PIN screen for that account instead of the email and password form.
export function pinDevice() {
  try {
    const v = JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null');
    return v && v.userId && v.deviceId && v.secret ? v : null;
  } catch {
    return null;
  }
}

export function savePinDevice(info) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(info));
  } catch {
    // storage blocked: the PIN still locks the app, but signing in with it cannot be remembered
  }
}

export function clearPinDevice() {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // nothing to remove
  }
}

// asked to create a PIN after the next screen opens (a password sign-in in the app sets this)
export function wantsPinSetup() {
  return read(SETUP_KEY) === '1';
}

export function setPinSetup(on) {
  try {
    if (on) {
      localStorage.setItem(SETUP_KEY, '1');
    } else {
      localStorage.removeItem(SETUP_KEY);
      // the question was closed without a PIN being made ("Skip for now"): remember it, so the next sign-in does not ask again
      if (!hasPin()) localStorage.setItem(SKIP_KEY, '1');
    }
  } catch {
    // it just is not asked
  }
}

// the person already said "Skip for now" on this phone
export function pinSetupSkipped() {
  return read(SKIP_KEY) === '1';
}

export function clearPinSetupSkipped() {
  try {
    localStorage.removeItem(SKIP_KEY);
  } catch {
    // nothing to remove
  }
}

// is the PIN on this phone this person's? (a PIN set before owners were recorded is treated as theirs, like claimLock does)
export function pinOwnedBy(userId) {
  if (!userId || !hasPin()) return false;
  const owner = read(OWNER_KEY);
  return !owner || owner === String(userId);
}

// removing the PIN removes the lock, so Face ID (which sits on top of it) goes too, and so does signing in with it
export function clearPin() {
  clearPinDevice();
  try {
    localStorage.removeItem(PIN_KEY);
    localStorage.removeItem(OWNER_KEY);
  } catch {
    // nothing to do
  }
  setFaceLockEnabled(false);
}

// ---- one PIN per account on this phone ----
// Every account that uses this phone keeps its OWN PIN. The PIN of the account being used sits in the normal keys above (so the rest of the app
// does not change); when another account signs in, the first one's PIN and PIN sign-in are put away here, and they come back when that account
// signs in again. Nobody ever has to make a new PIN just because someone else used the phone.
function readVault() {
  try {
    const v = JSON.parse(localStorage.getItem(VAULT_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function writeVault(vault) {
  try {
    const ids = Object.keys(vault);
    if (!ids.length) localStorage.removeItem(VAULT_KEY);
    else localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  } catch {
    // storage blocked: nothing can be put away
  }
}

function removeActiveKeys() {
  try {
    localStorage.removeItem(PIN_KEY);
    localStorage.removeItem(OWNER_KEY);
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // nothing to remove
  }
}

// puts the PIN that is in use away under its owner (when there is one), leaving the normal keys empty
export function stashActivePin() {
  const pin = read(PIN_KEY);
  const owner = read(OWNER_KEY);
  if (pin && owner) {
    const vault = readVault();
    vault[owner] = { pin, device: read(DEVICE_KEY) || null };
    // this phone keeps the PINs of the few accounts that used it last
    const ids = Object.keys(vault);
    if (ids.length > 8) delete vault[ids.find((id) => id !== owner)];
    writeVault(vault);
  }
  removeActiveKeys();
  setFaceLockEnabled(false); // Face ID belongs to the account that turned it on: it is turned on again from the Profile page
}

// makes this account's PIN the one in use: the active one when it is theirs, else theirs from the vault, else none (the first PIN is made later)
export function switchAccount(userId) {
  if (!userId) return;
  const id = String(userId);
  const owner = read(OWNER_KEY);
  if (read(PIN_KEY) && !owner) {
    // a PIN set before owners were recorded: it belongs to whoever is signed in now
    try {
      localStorage.setItem(OWNER_KEY, id);
    } catch {
      // fine: it is claimed again next time
    }
    return;
  }
  if (owner === id) return;
  stashActivePin();
  const vault = readVault();
  const mine = vault[id];
  if (mine && mine.pin) {
    try {
      localStorage.setItem(PIN_KEY, mine.pin);
      localStorage.setItem(OWNER_KEY, id);
      if (mine.device) localStorage.setItem(DEVICE_KEY, mine.device);
    } catch {
      // storage blocked: the PIN is made again
    }
    delete vault[id];
    writeVault(vault);
  } else {
    clearPinSetupSkipped(); // another person on this phone: they are asked once
  }
}

// The PIN stays on the phone when its owner logs out (they set it once, it is still there when they log back in, with the password or the PIN),
// and when ANOTHER account uses the phone it is only put away (switchAccount), never lost.
// It is only removed by "Forgot PIN?" (a new one is made), after too many wrong tries, or when the owner removes it on the Profile page.
export function claimLock(userId) {
  switchAccount(userId);
}

// "Not you?" on the PIN sign-in screen: the remembered account is put away (its PIN is kept for when it signs in again) and the password form opens
export function setRememberedAccountAside() {
  stashActivePin();
}

// the opposite: the next screen asks for the PIN once (used when the PIN is kept but this phone's PIN sign-in has to be linked again)
export function markLocked() {
  try {
    sessionStorage.removeItem('lb_unlocked');
  } catch {
    // nothing to clear
  }
}

// right after typing the password the person is not asked for the PIN as well
export function markUnlocked() {
  try {
    sessionStorage.setItem('lb_unlocked', '1');
  } catch {
    // it just asks once more
  }
}

// forget the whole lock (the PIN is forgotten, or another account is using this phone)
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
