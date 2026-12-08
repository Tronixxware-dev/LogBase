'use client';

import { useEffect, useRef, useState } from 'react';
import { useNativeApp } from '@/lib/nativeApp';

// Google's own "Continue with Google" button. It shows only when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set (so the page is safe to
// deploy before Google is set up) and never inside the store apps: Apple asks for "Sign in with Apple" next to any other
// sign-in button in an iPhone app, and Google blocks its sign-in inside an app's web view anyway.
// When the person picks an account, Google gives us a signed token (the "credential"); the server checks it (POST /auth/google).
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

let scriptPromise = null;
function loadGoogleScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = 'https://accounts.google.com/gsi/client';
      tag.async = true;
      tag.defer = true;
      tag.onload = () => resolve();
      tag.onerror = () => {
        scriptPromise = null; // try again next time
        reject(new Error('Google could not load'));
      };
      document.head.appendChild(tag);
    });
  }
  return scriptPromise;
}

export const googleSignInConfigured = Boolean(CLIENT_ID);

// where the login page leaves a Google sign-in (token, email, name) while the sign-up page asks for the business details
export const GOOGLE_SIGNUP_KEY = 'logbase_google_signup';

// onCredential(credential: string) runs when a Google account was chosen. text: 'continue_with' | 'signup_with' | 'signin_with'
export default function GoogleButton({ onCredential, text = 'continue_with' }) {
  const inApp = useNativeApp();
  const box = useRef(null);
  const latest = useRef(onCredential);
  latest.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID || inApp) return undefined;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => {
            if (response && response.credential) latest.current(response.credential);
          },
        });
        const width = Math.min(400, Math.max(240, Math.floor(box.current.offsetWidth || 360)));
        window.google.accounts.id.renderButton(box.current, { type: 'standard', theme: 'outline', size: 'large', text, shape: 'rectangular', logo_alignment: 'center', width });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [inApp, text]);

  if (!CLIENT_ID || inApp || failed) return null;
  return <div ref={box} className="flex min-h-[44px] w-full justify-center" />;
}
