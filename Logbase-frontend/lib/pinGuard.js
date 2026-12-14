// "Confirm with your PIN": before something sensitive (deleting a product, a refund, a stock write-off, a price change...)
// the store app asks for the 4-digit PIN again, like PalmPay and OPay do before sending money.
// Does nothing in a browser or when no PIN is set. The pop-up itself is components/PinConfirmHost.js.
import { hasPin } from '@/lib/appLock';
import { isNativeApp } from '@/lib/nativeApp';

let host = null;

export function registerPinHost(fn) {
  host = fn;
  return () => {
    if (host === fn) host = null;
  };
}

// resolves true when the PIN was typed right (or none is needed), false when it was cancelled or failed
export function confirmPin(reason) {
  if (!isNativeApp() || !hasPin() || !host) return Promise.resolve(true);
  return host(reason);
}
