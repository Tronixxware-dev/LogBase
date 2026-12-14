'use client';

import { useCallback, useEffect, useState } from 'react';
import PageHeader from '@/components/PageHeader';
import { SavedNote, SettingsSection, Toggle } from '@/components/SettingsParts';
import { ErrorBanner, Field, LoadingState, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { getDailyReportSettings, saveDailyReportSettings, sendDailyReportNow } from '@/lib/api';
import { useNativeApp } from '@/lib/nativeApp';
import { connectPhone, enablePush, pushAvailable, pushDebug, pushPermission } from '@/lib/push';

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: `${h % 12 || 12}:00 ${h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : 'in the evening'}`.replace('12:00 in the morning', '12:00 midnight').replace('12:00 in the afternoon', '12:00 noon') }));

// The owner's end-of-day report and big-sale alert, and getting alerts on this phone.
export default function DailyReportSettingsPage() {
  const inApp = useNativeApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState('');
  const [bigSale, setBigSale] = useState('');
  const [phone, setPhone] = useState('unknown');
  const [testNote, setTestNote] = useState('');
  const [connectNote, setConnectNote] = useState('');
  const [details, setDetails] = useState(null);

  const load = useCallback(() => {
    getDailyReportSettings()
      .then((d) => {
        setData(d);
        setBigSale(d.bigSaleAmount ? String(d.bigSaleAmount) : '');
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (inApp && pushAvailable()) pushPermission().then(setPhone);
  }, [inApp]);

  async function change(patch, key) {
    setError('');
    setSaved('');
    setBusy(key);
    try {
      setData(await saveDailyReportSettings(patch));
      setSaved(key);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function saveBigSale(e) {
    e.preventDefault();
    const clean = bigSale.replace(/,/g, '').trim();
    if (clean !== '' && !(Number(clean) >= 0)) return setError('Type the amount as a number, or leave it empty to turn this off.');
    await change({ bigSaleAmount: clean === '' ? 0 : Number(clean) }, 'bigSale');
  }

  async function turnOnPhone() {
    setError('');
    const result = await enablePush();
    setPhone(result);
    if (result === 'denied') setError('Alerts are blocked for LogBase on this phone. Open your phone settings, find LogBase, and allow notifications.');
    setTimeout(load, 2500); // the phone signs up a moment later
  }

  // permission is on but the server has no phone for this person: ask the phone for its token again and say what happened
  async function connectThisPhone() {
    setError('');
    setConnectNote('Connecting…');
    const result = await connectPhone();
    setConnectNote(result.message);
    setPhone(await pushPermission());
    setDetails(pushDebug());
    load();
  }

  async function sendNow() {
    setError('');
    setTestNote('');
    setBusy('test');
    try {
      const r = await sendDailyReportNow();
      setTestNote(`Sent. Look at the bell${data && data.phones > 0 ? ', your phone' : ''}${r.emailed ? ' and your email' : ''}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  if (!data && !error) return <LoadingState />;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Daily report & alerts" subtitle="Know how the day went without being in the shop." backHref="/dashboard/settings" backLabel="Back to settings" />
      <ErrorBanner message={error} />
      {data && (
        <>
          <SettingsSection title="End-of-day report" description="Sales, profit and who sold what, sent to you at the time you choose." icon="clock">
            <div className="divide-y divide-gray-100">
              <Toggle label="Send me a report every day" hint="By phone alert and in the bell. Turned off until you switch it on." checked={data.enabled} disabled={busy === 'enabled'} onChange={(v) => change({ enabled: v }, 'enabled')} />
              <Toggle label="Also email it to me" hint={data.emailReady ? 'To the email you sign in with.' : 'Email is not set up on the server yet.'} checked={data.email} disabled={busy === 'email' || !data.emailReady} onChange={(v) => change({ email: v }, 'email')} />
            </div>
            <div className="mt-4">
              <Field label="Send it at" hint="Nigerian time. The report covers the whole day so far.">
                <select value={data.hour} onChange={(e) => change({ hour: Number(e.target.value) }, 'hour')} disabled={busy === 'hour'} className={inputClass}>
                  {HOURS.map((h) => (
                    <option key={h.value} value={h.value}>{h.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" onClick={sendNow} disabled={busy === 'test'} className={secondaryButtonClass}>
                {busy === 'test' ? 'Sending…' : "Send me today's report now"}
              </button>
              {testNote && <p className="text-sm text-green-700">{testNote}</p>}
            </div>
            <div className="mt-2 min-h-5">
              <SavedNote show={saved === 'enabled' || saved === 'email' || saved === 'hour'} />
            </div>
          </SettingsSection>

          <SettingsSection title="Big sale alert" description="Get an alert the moment a sale reaches this amount." icon="bolt">
            <form onSubmit={saveBigSale} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[10rem] flex-1">
                <Field label="Alert me for any sale of at least" hint="Leave empty to turn it off. Sales you record yourself never alert you.">
                  <input inputMode="numeric" value={bigSale} onChange={(e) => { setSaved(''); setBigSale(e.target.value); }} placeholder="e.g. 500000" className={inputClass} />
                </Field>
              </div>
              <button type="submit" disabled={busy === 'bigSale'} className={primaryButtonClass}>Save</button>
            </form>
            <div className="mt-2 min-h-5">
              <SavedNote show={saved === 'bigSale'} />
            </div>
          </SettingsSection>

          <SettingsSection title="Alerts on your phone" description="The bell's alerts (low stock, returns, big sales, your report) also arrive on your phone, even when the app is closed." icon="bell">
            {inApp ? (
              phone === 'granted' ? (
                data.phones > 0 ? (
                  <p className="text-sm text-green-700">This phone is set up for alerts.{data.phones > 1 ? ` ${data.phones} phones are set up for you.` : ''}</p>
                ) : (
                  <div>
                    <p className="text-sm text-amber-700">Alerts are allowed on this phone, but LogBase has not saved it yet, so nothing can be sent to it.</p>
                    <button type="button" onClick={connectThisPhone} className={`${primaryButtonClass} mt-3`}>
                      Connect this phone
                    </button>
                    {connectNote && <p className="mt-3 text-sm text-gray-700">{connectNote}</p>}
                    {details && (
                      <p className="mt-2 break-words text-xs text-gray-500">
                        Details: permission {details.permission || '?'} · app plugin {details.plugin || '?'} · token {details.token || 'none'} · saved on server {details.server || 'no'}{details.error ? ` · error: ${details.error}` : ''}
                      </p>
                    )}
                  </div>
                )
              ) : phone === 'denied' ? (
                <p className="text-sm text-gray-600">Alerts are blocked for LogBase on this phone. Open your phone settings, find LogBase, and allow notifications.</p>
              ) : phone === 'unavailable' ? (
                <p className="text-sm text-gray-600">This version of the app cannot get phone alerts. Update LogBase from the app store, then come back here.</p>
              ) : (
                <button type="button" onClick={turnOnPhone} className={primaryButtonClass}>Turn on alerts on this phone</button>
              )
            ) : (
              <p className="text-sm text-gray-600">{data.phones > 0 ? `${data.phones} phone${data.phones === 1 ? ' is' : 's are'} set up for you. ` : ''}To get alerts on your phone, install the LogBase app, sign in, and tap &ldquo;Turn on alerts&rdquo;.</p>
            )}
            {!data.pushReady && <p className="mt-3 text-xs text-amber-700">Phone alerts are not switched on at the server yet, so for now alerts only show in the bell.</p>}
            <p className="mt-3 text-xs text-gray-500">Choose which kinds of alerts you get in Notification preferences.</p>
          </SettingsSection>
        </>
      )}
    </div>
  );
}
