'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { SettingsSection, SavedNote } from '@/components/SettingsParts';
import { ErrorBanner, Field, LoadingState, cardClass, inputClass, primaryButtonClass } from '@/components/ui';
import { usePlansHidden } from '@/lib/nativeApp';
import { getOnlineShop, saveOnlineShop } from '@/lib/api';
import { notifySuccess } from '@/lib/feedback';
import ShopProductPicker from '@/components/ShopProductPicker';

// The owner's online shop: switch it on, pick the link, write a line about the business, then share the link.
export default function OnlineShopSettingsPage() {
  const [shop, setShop] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [slug, setSlug] = useState('');
  const [about, setAbout] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const inApp = usePlansHidden(); // no plans or Pay buttons inside the store app
  const [locked, setLocked] = useState(false); // the plan does not include the online shop
  const [shownCount, setShownCount] = useState(null); // products showing, kept up to date by the picker below

  function fill(s) {
    setShop(s);
    setEnabled(s.enabled);
    setSlug(s.slug);
    setAbout(s.about);
  }

  useEffect(() => {
    let alive = true;
    getOnlineShop()
      .then((d) => alive && fill(d.shop))
      .catch((err) => {
        if (!alive) return;
        if (err.status === 402) setLocked(true);
        else setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaved(false);
    setSaving(true);
    try {
      const data = await saveOnlineShop({ enabled, slug: slug.trim().toLowerCase(), about });
      fill(data.shop);
      setSaved(true);
      notifySuccess(data.shop.enabled ? 'Your online shop is on' : 'Online shop saved', data.shop.enabled ? 'Share the link with your customers' : 'It is switched off');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (locked || (shop && shop.access && shop.access.state === 'ended')) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Online shop" subtitle="A page with your products and prices. Customers open it from a link and order on WhatsApp." backHref="/dashboard/settings" backLabel="Back to settings" />
        <div className={`${cardClass} p-8 text-center`}>
          <h2 className="text-base font-semibold text-gray-900">{inApp ? 'The online shop is not available on your account' : 'Your free month of the online shop has ended'}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
            {inApp
              ? 'Ask the owner of the business about the plan.'
              : 'Your products and shop link are saved. To keep your online shop open to customers, choose the Business plan, which also gives you unlimited stock, unlimited staff and the activity log.'}
          </p>
          {!inApp && (
            <Link href="/dashboard/billing" className={`${primaryButtonClass} mt-5`}>
              See plans
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!shop) return error ? <ErrorBanner message={error} /> : <LoadingState label="Loading…" />;

  const host = shop.url.replace(/\/s\/[^/]*$/, '').replace(/^https?:\/\//, '');
  const link = `${shop.url.replace(/\/s\/[^/]*$/, '')}/s/${slug.trim().toLowerCase() || shop.slug}`;
  const live = shop.enabled && shop.saved;
  const waText = encodeURIComponent(`Shop with us online: ${link}`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // the phone refused: the link is shown above, so it can be copied by hand
    }
  }

  const touch = (setter) => (e) => {
    setSaved(false);
    setter(e.target.value);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Online shop" subtitle="A page with your products and prices. Customers open it from a link and order on WhatsApp." backHref="/dashboard/settings" backLabel="Back to settings" />
      <ErrorBanner message={error} />

      {shop.access && shop.access.state === 'trial' && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {inApp
            ? `Your online shop is free for ${shop.access.days} more ${shop.access.days === 1 ? 'day' : 'days'}.`
            : `Your online shop is free for ${shop.access.days} more ${shop.access.days === 1 ? 'day' : 'days'}. To keep it after that, choose the Business plan on the Billing page.`}
        </div>
      )}
      {shop.access && shop.access.state === 'ready' && !inApp && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Your online shop is free for {shop.access.days} days from the day you save your link. To keep it after that, choose the Business plan.
        </div>
      )}

      {!shop.hasPhone && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Add your business phone number first, so customers can reach you on WhatsApp.{' '}
          <Link href="/dashboard/settings/organization" className="font-medium underline">
            Open Organization
          </Link>
        </div>
      )}

      <form onSubmit={save}>
        <SettingsSection title="Your shop page" icon="store">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">Show my online shop</p>
              <p className="text-xs text-gray-500">{enabled ? 'On: anyone with the link can see it.' : 'Off: nobody can open it.'}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label="Show my online shop"
              onClick={() => {
                setSaved(false);
                setEnabled(!enabled);
              }}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? 'bg-primary' : 'bg-gray-300'}`}
            >
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${enabled ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>

          <Field label="Your link" hint="Letters, numbers and dashes. Pick something short that customers can remember.">
            <div className="flex items-stretch overflow-hidden rounded-xl border border-gray-300 bg-white focus-within:border-primary">
              <span className="flex items-center bg-gray-50 px-3 text-sm text-gray-500">{host}/s/</span>
              <input value={slug} onChange={touch((v) => setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, '')))} maxLength={40} className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-gray-900 outline-none" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            </div>
          </Field>

          <Field label="A short line about your business (optional)" hint="Shown under your name, for example: Phones, laptops and accessories in Ikeja. Delivery nationwide.">
            <textarea value={about} onChange={touch(setAbout)} rows={2} maxLength={200} className={inputClass} />
          </Field>
        </SettingsSection>

        <div className="mb-6 flex flex-wrap items-center gap-4">
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <SavedNote show={saved} />
        </div>
      </form>

      {live && (
        <SettingsSection title="Share it" icon="sparkle">
          <p className="break-all rounded-xl bg-gray-50 px-4 py-3 text-sm font-medium text-gray-900">{shop.url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition active:scale-95">
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition active:scale-95">
              Share on WhatsApp
            </a>
            <a href={shop.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition active:scale-95">
              Open my shop
            </a>
          </div>
          <p className="mt-4 text-sm text-gray-600">
            {(shownCount ?? shop.productCount) > 0 ? `${shownCount ?? shop.productCount} ${(shownCount ?? shop.productCount) === 1 ? 'product is' : 'products are'} showing.` : 'No products are showing yet. Tick some below.'}
          </p>
        </SettingsSection>
      )}

      <ShopProductPicker onCount={setShownCount} />
    </div>
  );
}
