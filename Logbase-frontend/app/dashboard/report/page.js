'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createReportShare, listReportShares, previewReport, revokeReportShare } from '@/lib/api';
import { useUser } from '@/components/UserProvider';
import { formatDateTime } from '@/lib/format';
import { dayInput } from '@/lib/expenses';
import { dayLabel } from '@/lib/records';
import PageHeader from '@/components/PageHeader';
import ReportView from '@/components/ReportView';
import { Badge, ErrorBanner, Field, LoadingState, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { notifySuccess } from '@/lib/feedback';

const STATE = { active: { label: 'Open', tone: 'green' }, expired: { label: 'Expired', tone: 'gray' }, withdrawn: { label: 'Withdrawn', tone: 'red' } };

// One page that shows how the business trades, built only from what it recorded. The owner sees it first,
// and a bank or another person gets it only through a link the owner creates here: it expires, it can be withdrawn, and every opening is logged.
export default function ReportPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [includeTaxId, setIncludeTaxId] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loadedKey, setLoadedKey] = useState(null);
  const [shares, setShares] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const latest = useRef(0);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (includeTaxId) params.set('includeTaxId', 'true');
    const text = params.toString();
    return text ? `?${text}` : '';
  }, [from, to, includeTaxId]);
  const loading = loadedKey !== query;

  useEffect(() => {
    const ticket = ++latest.current;
    previewReport(query)
      .then((result) => {
        if (ticket !== latest.current) return;
        setReport(result.report);
        setError('');
        // the first answer tells us the default period, so the date boxes show it
        setFrom((v) => v || result.report.period.from);
        setTo((v) => v || result.report.period.to);
      })
      .catch((err) => ticket === latest.current && setError(err.message))
      .finally(() => ticket === latest.current && setLoadedKey(query));
  }, [query]);

  const loadShares = useCallback(() => {
    listReportShares()
      .then((r) => setShares(r.shares || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadShares();
  }, [loadShares, reloadKey]);

  // the "opened N times" line stays right when you come back to this page from another tab
  useEffect(() => {
    window.addEventListener('focus', loadShares);
    return () => window.removeEventListener('focus', loadShares);
  }, [loadShares]);

  return (
    <>
      <PageHeader
        title="Business report"
        subtitle="One page that shows how your business trades, built from your records. Nobody sees it unless you share it, and you can withdraw it any time. It never shows customer names or phone numbers. Only you can see this page."
      />
      <ErrorBanner message={error} />

      <div className={`${cardClass} mb-5 flex flex-wrap items-end gap-3 p-4`}>
        <Field label="From"><input type="date" max={dayInput()} value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} aria-label="From" /></Field>
        <Field label="To"><input type="date" max={dayInput()} value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} aria-label="To" /></Field>
        <label className="flex items-center gap-2 pb-2.5 text-sm text-gray-700">
          <input type="checkbox" checked={includeTaxId} onChange={(e) => setIncludeTaxId(e.target.checked)} />
          Show my Tax ID on the report
        </label>
      </div>

      {loading && !report ? <LoadingState label="Building your report…" /> : <div className={loading ? 'opacity-60' : ''}><ReportView report={report} meta={{ preview: true }} /></div>}

      <ShareForm from={from} to={to} includeTaxId={includeTaxId} onShared={() => setReloadKey((k) => k + 1)} />
      <Shares shares={shares} reload={() => setReloadKey((k) => k + 1)} />
    </>
  );
}

const NAME_KEY = 'logbase_report_owner_name';

function ShareForm({ from, to, includeTaxId, onShared }) {
  const { user } = useUser();
  const [approverName, setApproverName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [days, setDays] = useState(7);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState(null);
  const [copied, setCopied] = useState(false);

  // the owner's full name is remembered on this device, so it is typed once
  useEffect(() => {
    let saved = '';
    try {
      saved = localStorage.getItem(NAME_KEY) || '';
    } catch {}
    const timer = setTimeout(() => setApproverName((v) => v || saved || (user && user.name) || ''), 0);
    return () => clearTimeout(timer);
  }, [user]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setCopied(false);
    if (approverName.trim().length < 3) return setError('Enter your full name. It is printed on the report as the person who released it.');
    if (!recipientName.trim()) return setError('Say who you are sharing the report with.');
    if (!consent) return setError('Tick the box to confirm you agree to share this report.');
    setSaving(true);
    try {
      const result = await createReportShare({ approverName: approverName.trim(), recipientName: recipientName.trim(), purpose: purpose.trim(), from, to, days, includeTaxId, consent: true });
      setLink({ url: `${window.location.origin}/report/${result.token}`, name: recipientName.trim(), expiresAt: result.share.expiresAt });
      try {
        localStorage.setItem(NAME_KEY, approverName.trim());
      } catch {}
      notifySuccess('Link created', `For ${recipientName.trim()}`);
      setRecipientName('');
      setPurpose('');
      setConsent(false);
      onShared();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={`${cardClass} mt-6 p-4 sm:p-5`}>
      <h2 className="text-base font-semibold text-gray-900">Share this report</h2>
      <p className="mb-3 text-sm text-gray-500">The person you share it with sees exactly the report above, as it is now. They cannot see anything else in your account.</p>
      <ErrorBanner message={error} />
      {link && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800" role="status">
          <p className="font-medium">Link for {link.name}. It works until {formatDateTime(link.expiresAt)}.</p>
          <p className="mt-1 break-all font-mono text-xs" data-testid="share-link">{link.url}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={secondaryButtonClass}>{copied ? 'Copied' : 'Copy the link'}</button>
          </div>
          <p className="mt-2 text-xs">Copy it now. For your safety, this link cannot be shown again after you leave this page. If you lose it, withdraw it and make a new one.</p>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Your full name" hint="Printed on the report as the owner who released it, for example Samuel Olaniyi.">
          <input value={approverName} onChange={(e) => setApproverName(e.target.value)} maxLength={80} className={inputClass} aria-label="Your full name" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Who is it for?"><input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} maxLength={100} className={inputClass} placeholder="e.g. Bank of Industry" aria-label="Who is it for" /></Field>
          <Field label="Why? (optional)"><input value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={200} className={inputClass} placeholder="e.g. Loan application" aria-label="Purpose" /></Field>
          <Field label="Link stays open for">
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputClass} aria-label="Link stays open for">
              {[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'}</option>)}
            </select>
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
          <span>I agree to share this report{from && to ? ` (${dayLabel(from)} to ${dayLabel(to)})` : ''} with the person I name, using a link that stops working on its expiry date or when I withdraw it.</span>
        </label>
        <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? 'Creating…' : 'Create the link'}</button>
      </form>
    </section>
  );
}

function Shares({ shares, reload }) {
  const [error, setError] = useState('');

  async function revoke(s) {
    if (!window.confirm(`Withdraw the link shared with ${s.recipientName}? It stops working at once.`)) return;
    setError('');
    try {
      await revokeReportShare(s.id);
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="mt-6">
      <h2 className="mb-3 text-base font-semibold text-gray-900">Links you have shared</h2>
      <ErrorBanner message={error} />
      {shares.length === 0 ? (
        <div className={`${cardClass} p-6 text-center text-sm text-gray-500`}>You have not shared this report with anyone.</div>
      ) : (
        <ul className={`${cardClass} divide-y divide-gray-100`}>
          {shares.map((s) => {
            const st = STATE[s.state] || STATE.expired;
            return (
              <li key={s.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">{s.recipientName}{s.purpose ? ` · ${s.purpose}` : ''} · {s.reference}</p>
                    <p className="text-xs text-gray-500">
                      Report for {dayLabel(s.from)} to {dayLabel(s.to)} · approved by {s.consentByName} on {dayLabel(s.consentAt)} · {s.state === 'withdrawn' ? `withdrawn ${dayLabel(s.revokedAt)}` : `open until ${formatDateTime(s.expiresAt)}`}
                    </p>
                    <p className="text-xs text-gray-400">
                      Opened {s.accessCount} time{s.accessCount === 1 ? '' : 's'}{s.lastAccessAt ? `, last on ${formatDateTime(s.lastAccessAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {s.state === 'active' && <button type="button" onClick={() => revoke(s)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">Withdraw</button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
