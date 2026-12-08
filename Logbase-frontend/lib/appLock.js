// App lock: inside the store apps, ask for Face ID / fingerprint (or the phone's screen lock) when the app opens or comes back
// from the background. It is the owner's choice (profile page) and stays on this phone only.
//
// The check itself comes from the native plugin @capgo/capacitor-native-biometric. The website finds it at runtime, so an older
// store build that does not have the plugin simply never shows the lock (and the profile page never offers it).

const FLAG = 'logbase_app_lock';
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

export function appLockEnabled() {
  try {
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

export function setAppLockEnabled(on) {
  try {
    if (on) localStorage.setItem(FLAG, '1');
    else localStorage.removeItem(FLAG);
  } catch {
    // storage blocked: the lock cannot be saved
  }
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
