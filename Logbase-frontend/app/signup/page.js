'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AGENT_OFFER } from '@/lib/agentOffer';
import { applyAsAgent, googleAuth, registerBusiness, saveOrganization, setToken, uploadLogo } from '@/lib/api';
import { BusinessPictureField } from '@/components/BusinessMark';
import { afterSignInTheme } from '@/lib/theme';
import { claimLock, hasPin, markUnlocked, setPinSetup } from '@/lib/appLock';
import AuthShell, { AuthButton, AuthDivider, AuthError, AuthField, PasswordHint } from '@/components/AuthShell';
import GoogleButton, { GOOGLE_SIGNUP_KEY, googleSignInConfigured } from '@/components/GoogleButton';
import { Icon } from '@/components/Icons';
import { BUSINESS_TYPES, DEFAULT_BUSINESS_TYPE } from '@/lib/businessTypes';
import { PLANS, TRIAL_DAYS, naira } from '@/lib/site';
import { useNativeApp } from '@/lib/nativeApp';

const PLAN_KEYS = PLANS.map((p) => p.key);

// The plans, opened from "Change" on the sign-up form. A paid plan lets the person try the app with a few products first and
// pay when they want to add more (the server enforces that); the Free plan needs no payment at all.
function PlanPicker({ plan, interval, onPlan, onInterval, onDone }) {
  return (
    <div className="space-y-4 rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
      <div className="inline-flex rounded-xl bg-gray-100 p-1" role="group" aria-label="Billing period">
        {[
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly · 2 months free' },
        ].map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onInterval(o.value)}
            aria-pressed={interval === o.value}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${interval === o.value ? 'bg-white font-medium text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
          >
            {o.label}
          </button>
        ))}
      </div>

      <div role="radiogroup" aria-label="Plan" className="space-y-2">
        {PLANS.map((p) => {
          const selected = plan === p.key;
          const price = interval === 'yearly' ? p.yearly : p.monthly;
          return (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onPlan(p.key)}
              className={`block w-full rounded-xl border bg-white p-4 text-left transition ${selected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-gray-200 hover:border-gray-300'}`}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className={`text-base font-semibold ${selected ? 'text-primary' : 'text-gray-900'}`}>
                  {p.name}
                  {p.popular && <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Most popular</span>}
                </span>
                <span className="text-sm font-semibold text-gray-900">{p.key === 'free' ? 'Free' : `${naira(price)} / ${interval === 'yearly' ? 'year' : 'month'}`}</span>
              </span>
              <span className="mt-1 block text-xs text-gray-500">{p.tagline}</span>
              <span className="mt-2 block text-xs text-gray-600">{p.features.join(' · ')}</span>
              {p.key !== 'free' && <span className="mt-2 block text-xs font-medium text-green-700">Try {p.name} free for {TRIAL_DAYS} days. No card needed.</span>}
            </button>
          );
        })}
      </div>

      <button type="button" onClick={onDone} className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-dark">
        Use this plan
      </button>
    </div>
  );
}

// "Register as a Sales Agent": an application, not an account. The Programme Desk looks at it and sends an acceptance email with a link.
function Naira({ value }) {
  return <span className="whitespace-nowrap">₦{Number(value).toLocaleString('en-NG')}</span>;
}

// What an agent earns, so people can see it before they apply. The way of working changes the weekly target.
function AgentOffer({ mode }) {
  const o = AGENT_OFFER;
  const t = o.weekly[mode];
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
        <p className="text-base font-semibold text-teal-900">Earn with LogBase. Withdraw every day.</p>
        <p className="mt-1 text-sm leading-relaxed text-teal-800">
          Help shops start using LogBase and get paid for each one that gets going. Hit your weekly target for a bonus. Ask to withdraw your earnings <span className="font-semibold">any day</span>, from <Naira value={o.minWithdraw} />, straight to your bank account.
        </p>
      </div>
      <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white text-sm">
        <li className="flex items-start justify-between gap-3 px-4 py-3">
          <span className="text-gray-700">
            <span className="block font-medium text-gray-900">New Shop Bonus</span>
            For every shop you sign up that pays and starts selling
          </span>
          <span className="shrink-0 text-right font-semibold text-gray-900">
            <Naira value={o.newShop.starter} /> to <Naira value={o.newShop.business} />
          </span>
        </li>
        <li className="flex items-start justify-between gap-3 px-4 py-3">
          <span className="text-gray-700">
            <span className="block font-medium text-gray-900">Renewals, for 12 months</span>
            A share of every later payment from your shops
          </span>
          <span className="shrink-0 text-right font-semibold text-gray-900">
            {o.renewalFrom}% to {o.renewalTo}%
          </span>
        </li>
        <li className="flex items-start justify-between gap-3 px-4 py-3">
          <span className="text-gray-700">
            <span className="block font-medium text-gray-900">Weekly target bonus</span>
            {t.reach} {mode === 'remote' ? 'people reached' : 'shops visited'}, {t.demos} demos and {t.registrations} shops registered in a week
          </span>
          <span className="shrink-0 text-right font-semibold text-gray-900">
            <Naira value={o.weekly.bonus} />
          </span>
        </li>
        <li className="flex items-start justify-between gap-3 px-4 py-3">
          <span className="text-gray-700">
            <span className="block font-medium text-gray-900">Monthly milestones</span>
            {o.milestones.map((m) => m.shops).join(' or ')} new shops in a month
          </span>
          <span className="shrink-0 text-right font-semibold text-gray-900">
            <Naira value={o.milestones[0].amount} /> or <Naira value={o.milestones[1].amount} />
          </span>
        </li>
      </ul>
      <p className="text-xs leading-relaxed text-gray-500">
        A shop counts once it has paid and has at least 5 products and 2 sales in its first 14 days. Earnings are real: you see every naira on your Money page, and withdraw it once a day.
      </p>
    </div>
  );
}

function AgentApply() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', city: '', about: '', workMode: 'field' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await applyAsAgent(form);
      setSent(true);
    } catch (err) {
      setError(err.message || 'The application could not be sent. Try again.');
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-900">
        <p className="text-base font-semibold">Application received</p>
        <p className="mt-2 leading-relaxed">
          Thank you, {form.name.trim().split(/\s+/)[0]}. The LogBase Programme Desk will look at it. If you are accepted, we send an email to <span className="break-all font-medium">{form.email}</span> with a link to set your password.
        </p>
      </div>
    );
  }

  const modes = [
    { value: 'field', title: 'In the field', text: 'Visit shops in your area' },
    { value: 'remote', title: 'Remotely', text: 'Phone, WhatsApp and online' },
  ];

  return (
    <form onSubmit={submit} className="space-y-4">
      <AuthError>{error}</AuthError>
      <AgentOffer mode={form.workMode} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-gray-700">How do you want to work?</legend>
        <div className="grid grid-cols-2 gap-2">
          {modes.map((m) => (
            <label key={m.value} className={`cursor-pointer rounded-xl border p-3 text-sm transition ${form.workMode === m.value ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-500' : 'border-gray-300 bg-white hover:border-gray-400'}`}>
              <input type="radio" name="workMode" value={m.value} checked={form.workMode === m.value} onChange={change} className="sr-only" />
              <span className="block font-semibold text-gray-900">{m.title}</span>
              <span className="block text-xs text-gray-500">{m.text}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500">{form.workMode === 'remote' ? 'Work from home, a phone and data are enough. Same pay as field agents.' : 'You meet shop owners in person and help them set up.'}</p>
      </fieldset>
      <AuthField label="Full name" icon="user" name="name" value={form.name} onChange={change} required autoComplete="name" placeholder="e.g. Amaka Obi" />
      <AuthField label="Email" icon="mail" type="email" name="email" value={form.email} onChange={change} required autoComplete="email" placeholder="you@example.com" />
      <AuthField label="Phone number" icon="phone" type="tel" name="phone" value={form.phone} onChange={change} required autoComplete="tel" inputMode="tel" placeholder="e.g. 0800 000 0000" />
      <AuthField label="Town or city (optional)" icon="pin" name="city" value={form.city} onChange={change} autoComplete="address-level2" placeholder={form.workMode === 'remote' ? 'Where you live' : 'Where you will work'} />
      <AuthField label="Tell us about yourself (optional)" icon="note" name="about" value={form.about} onChange={change} maxLength={400} placeholder="Any sales or shop experience" />
      <div className="pt-1">
        <AuthButton loading={loading} loadingText="Sending…">
          Send my application
        </AuthButton>
      </div>
    </form>
  );
}

const selectClass =
  'h-12 w-full appearance-none rounded-xl border border-gray-300 bg-white pl-11 pr-10 text-sm text-gray-900 shadow-xs transition hover:border-gray-400';

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    businessName: '',
    businessType: DEFAULT_BUSINESS_TYPE,
    businessEmail: '',
    ownerName: '',
    phone: '',
    password: '',
    referralCode: '',
  });
  const [picture, setPicture] = useState({ file: null, avatar: '' }); // the logo or avatar chosen on the form
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const inApp = useNativeApp(); // inside the store apps, sign-up shows no plans or Google (the Free plan is used)
  const [plan, setPlan] = useState('free');
  const [interval, setInterval] = useState('monthly');
  const [showPlans, setShowPlans] = useState(false);
  const [showReferral, setShowReferral] = useState(false);
  const [mode, setMode] = useState('business'); // 'business' | 'agent' (register as a Sales Agent)
  const [google, setGoogle] = useState(null); // { credential, email, name } once a Google account is chosen and there is no LogBase account yet
  const picked = PLANS.find((p) => p.key === plan) || PLANS[0];
  const type = BUSINESS_TYPES.find((t) => t.key === form.businessType) || BUSINESS_TYPES[0];

  // …/signup?as=agent opens the Sales Agent form
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('as') === 'agent') setMode('agent');
    } catch {
      // the business form stays
    }
  }, []);

  // a link that carries a plan (…/signup?plan=starter&interval=yearly, from the pricing section) has it picked already
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get('plan');
      if (wanted && PLAN_KEYS.includes(wanted)) setPlan(wanted);
      if (params.get('interval') === 'yearly') setInterval('yearly');
    } catch {
      // no address to read: Free stays picked
    }
  }, []);

  // a link that carries a code (…/signup?ref=ABC123) fills the code in
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (ref) {
        setForm((f) => (f.referralCode ? f : { ...f, referralCode: ref.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20) }));
        setShowReferral(true);
      }
    } catch {
      // no address to read: the field stays hidden
    }
  }, []);

  // arriving from the login page's Google button with an account that does not exist yet
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('google') !== '1') return;
      const saved = JSON.parse(sessionStorage.getItem(GOOGLE_SIGNUP_KEY) || 'null');
      sessionStorage.removeItem(GOOGLE_SIGNUP_KEY);
      if (saved && saved.credential) setGoogle(saved);
    } catch {
      // nothing saved: the normal form shows
    }
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function enter(data) {
    setToken(data.token);
    afterSignInTheme();
    markUnlocked();
    if (inApp) {
      claimLock(data.user && data.user.id); // another account's PIN on this phone is put away, not lost
      if (!hasPin()) setPinSetup(true); // the app offers to create a PIN once the dashboard opens
    }
    router.push(data.user && data.user.role === 'agent' ? '/agent' : '/dashboard');
  }

  const chosenPlan = inApp ? 'free' : plan;

  // the business picture is saved right after the account exists; a problem here never stops the sign-up
  async function savePicture(data, viaGoogle) {
    try {
      if (!picture.file && !picture.avatar) return;
      setToken(data.token);
      if (picture.file) await uploadLogo(picture.file);
      else if (viaGoogle) await saveOrganization({ avatar: picture.avatar });
    } catch (e) {
      /* the picture can be added later in Settings */
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const digits = form.phone.replace(/\D/g, '');
    if (!/^\+?[0-9\s\-()]+$/.test(form.phone.trim()) || digits.length < 7 || digits.length > 15) return setError('Enter your phone number');
    if (!google) {
      if (form.password.length < 8) return setError('The password must be at least 8 characters');
      if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) return setError('The password must have at least one letter and one number');
    }
    setLoading(true);
    try {
      if (google) {
        const data = await googleAuth({
          credential: google.credential,
          businessName: form.businessName,
          businessType: form.businessType,
          phone: form.phone,
          plan: chosenPlan,
          interval,
          referralCode: form.referralCode,
        });
        await savePicture(data, true);
        enter(data);
      } else {
        // one email: the business email is also the login
        const data = await registerBusiness({ ...form, avatar: picture.file ? '' : picture.avatar, plan: chosenPlan, interval });
        await savePicture(data, false);
        enter(data);
      }
    } catch (err) {
      setError(err.message);
      if (google && err.status === 401) setGoogle(null); // the Google sign-in expired: start again
    } finally {
      setLoading(false);
    }
  }

  // the Google button on this page: logs in when there is an account, or switches the form to "business details only"
  async function handleGoogle(credential) {
    setError('');
    setLoading(true);
    try {
      enter(await googleAuth({ credential }));
    } catch (err) {
      if (err.code === 'NO_ACCOUNT') {
        setGoogle({ credential, email: err.data.email, name: err.data.name });
        setLoading(false);
        return;
      }
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={mode === 'agent' ? 'Become a LogBase Sales Agent' : 'Create your LogBase account'}
      subtitle={mode === 'agent' ? 'Apply to join the sales team, in the field or remotely.' : google ? 'One last step: tell us about your business.' : "Set up your business in a minute. You'll be signed in as the administrator."}
      footer={
        <>
          Already have an account?{' '}
          <a href="/login" className="font-medium text-primary hover:underline">
            Log in
          </a>
        </>
      }
    >
      {!google && (
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="group" aria-label="What are you signing up as?">
          {[
            { value: 'business', label: 'My business' },
            { value: 'agent', label: 'Sales agent' },
          ].map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setMode(o.value)}
              aria-pressed={mode === o.value}
              className={`rounded-lg px-3 py-2 text-sm transition ${mode === o.value ? 'bg-white font-medium text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}

      {mode === 'agent' && !google && <AgentApply />}

      {(mode === 'business' || google) && <AuthError>{error}</AuthError>}

      {(mode === 'business' || google) && !google && googleSignInConfigured && !inApp && (
        <>
          <GoogleButton onCredential={handleGoogle} text="signup_with" />
          <AuthDivider>or sign up with email</AuthDivider>
        </>
      )}

      {google && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span className="min-w-0">
            Signing up with Google as <span className="font-medium break-all">{google.email}</span>
          </span>
          <button type="button" onClick={() => setGoogle(null)} className="shrink-0 font-medium underline">
            Change
          </button>
        </div>
      )}

      {(mode === 'business' || google) && (
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField label="Business name" icon="store" name="businessName" value={form.businessName} onChange={handleChange} required autoComplete="organization" placeholder="e.g. Adeyemi & Sons" />

        <BusinessPictureField value={picture} onChange={setPicture} businessType={form.businessType} inApp={inApp} />

        {/* the kind of business decides the menus and pages you get */}
        <div>
          <label htmlFor="businessType" className="mb-1.5 block text-sm font-medium text-gray-700">
            What kind of business do you run?
          </label>
          <div className="relative">
            <Icon name={type.icon} className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400" />
            <select id="businessType" name="businessType" value={form.businessType} onChange={handleChange} className={selectClass}>
              {BUSINESS_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <Icon name="chevron" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          </div>
          <p className="mt-1.5 text-xs text-gray-500">{type.blurb}</p>
        </div>

        <AuthField label="Phone number" icon="phone" type="tel" name="phone" value={form.phone} onChange={handleChange} required autoComplete="tel" inputMode="tel" placeholder="e.g. 0800 000 0000" />

        {!google && (
          <>
            <AuthField
              label="Business email"
              icon="mail"
              type="email"
              name="businessEmail"
              value={form.businessEmail}
              onChange={handleChange}
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@yourbusiness.com"
            />
            <p className="-mt-2 text-xs text-gray-500">You will use this email to log in.</p>

            <AuthField label="Full name" icon="user" name="ownerName" value={form.ownerName} onChange={handleChange} required autoComplete="name" placeholder="e.g. Amaka Obi" />

            <div>
              <AuthField
                label="Password"
                icon="lock"
                type="password"
                name="password"
                value={form.password}
                onChange={handleChange}
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="At least 8 characters"
              />
              <PasswordHint value={form.password} />
            </div>
          </>
        )}

        {/* the plan: Free unless the person picks another (not shown inside the store apps) */}
        {!inApp && !showPlans && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm">
            <span className="text-gray-700">
              <span className="font-medium">{picked.name} plan</span>
              {plan !== 'free' && ` · ${naira(interval === 'yearly' ? picked.yearly : picked.monthly)} / ${interval === 'yearly' ? 'year' : 'month'}, paid after you try it`}
            </span>
            <button type="button" onClick={() => setShowPlans(true)} className="font-medium text-primary hover:underline">
              Change
            </button>
          </div>
        )}
        {!inApp && showPlans && <PlanPicker plan={plan} interval={interval} onPlan={setPlan} onInterval={setInterval} onDone={() => setShowPlans(false)} />}

        {/* only for people who were given a code */}
        {!showReferral ? (
          <button type="button" onClick={() => setShowReferral(true)} className="text-sm font-medium text-primary hover:underline">
            Have a referral code?
          </button>
        ) : (
          <AuthField
            label="Referral code (optional)"
            icon="tag"
            name="referralCode"
            value={form.referralCode}
            onChange={(e) => setForm({ ...form, referralCode: e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20) })}
            autoComplete="off"
            placeholder="If someone told you about LogBase"
          />
        )}

        <div className="pt-1">
          <AuthButton loading={loading} loadingText="Creating account…">
            Create account
          </AuthButton>
        </div>
      </form>
      )}
    </AuthShell>
  );
}
