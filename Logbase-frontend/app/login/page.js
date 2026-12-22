'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { googleAuth, login, setToken } from '@/lib/api';
import AuthShell, { AuthButton, AuthDivider, AuthError, AuthField } from '@/components/AuthShell';
import GoogleButton, { GOOGLE_SIGNUP_KEY, googleSignInConfigured } from '@/components/GoogleButton';
import { useNativeApp } from '@/lib/nativeApp';
import { afterSignInTheme } from '@/lib/theme';
import { claimLock, clearPin, clearPinDevice, clearPinSetupSkipped, hasPin, markLocked, markUnlocked, pinDevice, pinOwnedBy, pinSetupSkipped, setPinSetup, setRememberedAccountAside } from '@/lib/appLock';
import PinSignIn from '@/components/PinSignIn';

export default function LoginPage() {
  const router = useRouter();
  const inApp = useNativeApp(); // Continue with Google is for the website only (see components/GoogleButton.js)
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleted, setDeleted] = useState(false); // sent here right after deleting the account
  const [account, setAccount] = useState(null); // the account remembered on this phone: it signs in with its PIN
  const [usePassword, setUsePassword] = useState(false);
  const resetPin = useRef(false); // the person chose "Forgot PIN?": the password sign-in then makes a NEW PIN

  // the email used last time on this device is filled in (never the password: the phone's or browser's password manager offers that)
  useEffect(() => {
    try {
      const saved = localStorage.getItem('logbase_last_email');
      if (saved) setForm((f) => (f.email ? f : { ...f, email: saved }));
    } catch {
      // storage blocked: the person just types it
    }
  }, []);

  useEffect(() => {
    if (inApp) setAccount(pinDevice());
  }, [inApp]);

  useEffect(() => {
    let flagged = false;
    try {
      flagged = sessionStorage.getItem('logbase_account_deleted') === '1';
      sessionStorage.removeItem('logbase_account_deleted');
    } catch {
      /* no saved flag */
    }
    if (flagged || new URLSearchParams(window.location.search).get('deleted') === '1') setDeleted(true);
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // a link from an email can say where to go after signing in (…/login?next=/dashboard/billing): only pages inside the dashboard are allowed
  function nextPage() {
    try {
      const wanted = new URLSearchParams(window.location.search).get('next') || '';
      if (/^\/dashboard(\/[A-Za-z0-9\-_/]*)?$/.test(wanted)) return wanted;
    } catch {
      /* no address to read */
    }
    return '/dashboard';
  }

  // byPin: signed in with the PIN.
  // A password sign-in in the app KEEPS this person's PIN that is already on the phone (it is never asked for again as a "new" one).
  // A new PIN is only asked for when there is none (first time, or another account used this phone), or when "Forgot PIN?" was chosen.
  function enter(data, { byPin = false } = {}) {
    setToken(data.token);
    afterSignInTheme();
    if (!inApp || byPin) {
      markUnlocked();
    } else {
      const userId = data.user && data.user.id;
      // every account on this phone has its own PIN: this account's comes back, and the PIN of whoever used the phone before is only put away
      claimLock(userId);
      if (!resetPin.current && hasPin() && pinOwnedBy(userId)) {
        // their own PIN is still here. If the phone's PIN sign-in is still linked, there is nothing to ask. If it is not (the server could
        // not be reached when the PIN was made, or the phone was forgotten), the PIN screen opens once: typing the same PIN links it again.
        const device = pinDevice();
        if (device && String(device.userId) === String(userId)) markUnlocked();
        else markLocked();
      } else {
        clearPin();
        if (!pinSetupSkipped()) setPinSetup(true); // "Skip for now" is remembered: it is not asked at every sign-in
        markUnlocked();
      }
    }
    resetPin.current = false;
    router.push(data.user && data.user.role === 'agent' ? '/agent' : nextPage());
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await login(form);
      try {
        localStorage.setItem('logbase_last_email', form.email.trim());
      } catch {
        // fine: next time it is simply not filled in
      }
      enter(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle(credential) {
    setError('');
    setLoading(true);
    try {
      enter(await googleAuth({ credential }));
    } catch (err) {
      if (err.code === 'NO_ACCOUNT') {
        // a Google email with no LogBase account yet: carry on to sign up (only the business details are left to ask)
        try {
          sessionStorage.setItem(GOOGLE_SIGNUP_KEY, JSON.stringify({ credential, email: err.data.email, name: err.data.name }));
        } catch {
          /* the sign-up page will ask to use Google again */
        }
        router.push('/signup?google=1');
        return;
      }
      setError(err.message);
      setLoading(false);
    }
  }

  const first = account && account.name ? String(account.name).trim().split(/\s+/)[0] : '';

  // after "Log out" the app opens on the PIN screen of the account it remembers (the password form is one tap away)
  if (inApp && account && !usePassword) {
    return (
      <AuthShell
        title={first ? `Welcome back, ${first}` : 'Welcome back'}
        subtitle="Enter your PIN to open LogBase."
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                resetPin.current = true;
                setUsePassword(true);
              }}
              className="font-medium text-primary hover:underline"
            >
              Forgot PIN? Use password
            </button>
            <span className="mx-2 text-gray-300">·</span>
            <button
              type="button"
              onClick={() => {
                setRememberedAccountAside(); // their PIN is kept for when they sign in again
                setAccount(null);
              }}
              className="font-medium text-primary hover:underline"
            >
              Not you?
            </button>
          </>
        }
      >
        <PinSignIn
          account={account}
          onSuccess={(data) => enter(data, { byPin: true })}
          onUsePassword={(message, code) => {
            // too many wrong PINs: forget it and make a new one. Any other reason (this phone's PIN sign-in was removed on the server, the password
            // changed): the PIN on the phone is still theirs, only the link to the server is dropped and made again the next time they type the PIN.
            if (code === 'PIN_LOCKED') {
              clearPin();
              clearPinSetupSkipped();
            } else {
              clearPinDevice();
            }
            setAccount(null);
            setError(message);
          }}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Log in to LogBase"
      subtitle="Welcome back — enter your details to continue."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <a href="/signup" className="font-medium text-primary hover:underline">
            Sign up
          </a>
        </>
      }
    >
      {deleted && (
        <p role="status" className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
          Your account has been deleted.
        </p>
      )}
      <AuthError>{error}</AuthError>

      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          label="Email"
          icon="mail"
          type="email"
          name="email"
          value={form.email}
          onChange={handleChange}
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          placeholder="you@yourbusiness.com"
        />

        <AuthField
          label="Password"
          icon="lock"
          type="password"
          name="password"
          value={form.password}
          onChange={handleChange}
          required
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Your password"
          right={
            <a href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
              Forgot password?
            </a>
          }
        />

        <AuthButton loading={loading} loadingText="Logging in…">
          Log in
        </AuthButton>
      </form>

      {googleSignInConfigured && !inApp && (
        <>
          <AuthDivider>or</AuthDivider>
          <GoogleButton onCredential={handleGoogle} text="signin_with" />
        </>
      )}
    </AuthShell>
  );
}
