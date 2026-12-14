// Saves a new PIN: the lock on this phone (works offline) and the PIN sign-in on the server (needs the internet).
import { resetDevicePin, setDevicePin } from '@/lib/api';
import { faceLockEnabled, pinDevice, savePinDevice, setPin, setPinSetup, storeFacePin } from '@/lib/appLock';

// pin: 4 digits; user: the signed-in user; password: only for "Forgot PIN?" (the server checks it first).
// Returns { signIn } where signIn is false when the server could not be reached (the PIN still locks the app on this phone,
// but "Log out" will ask for the password until the PIN is saved again while online).
// Throws (with the server's message) when the password is wrong.
// quiet: do not touch the Face ID copy (Android would show a face check)
export async function savePin(pin, user, { password, quiet = false } = {}) {
  const known = pinDevice();
  const deviceId = known && String(known.userId) === String(user.id) ? known.deviceId : undefined;
  let info = null;

  if (password) {
    info = await resetDevicePin({ pin, password, deviceId });
  }
  if (!(await setPin(pin, user.id))) throw new Error('The PIN could not be saved on this phone.');
  if (!info) {
    try {
      info = await setDevicePin({ pin, deviceId });
    } catch {
      info = null;
    }
  }
  setPinSetup(false);
  // Face ID sign-in keeps its own copy of the PIN: it follows the change
  if (!quiet && faceLockEnabled()) storeFacePin(user.id, pin).catch(() => {});
  if (!info) return { signIn: false };
  savePinDevice({ userId: String(user.id), name: user.name || '', photoUrl: user.photoUrl || '', deviceId: info.deviceId, secret: info.secret });
  return { signIn: true };
}
