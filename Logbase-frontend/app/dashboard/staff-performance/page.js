'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import { Icon } from '@/components/Icons';
import { ErrorBanner, LoadingState, cardClass, inputClass } from '@/components/ui';
import { getStaffPerformance, saveCommissionBasis, setStaffCommission } from '@/lib/api';
import { formatMoney } from '@/lib/format';

const DAY = 24 * 60 * 60 * 1000;

// Nigerian "today" as a day key (the server counts days the same way)
function todayKey() {
  return new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
}
function shiftDays(key, days) {
  return new Date(new Date(`${key}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);
}
function presets() {
  const today = todayKey();
  const monthStart = `${today.slice(0, 8)}01`;
  const lastMonthEnd = shiftDays(monthStart, -1);
  return [
    { id: 'today', label: 'Today', from: today, to: today },
    { id: '7', label: 'Last 7 days', from: shiftDays(today, -6), to: today },
    { id: 'month', label: 'This month', from: monthStart, to: today },
    { id: 'last', label: 'Last month', from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
  ];
}

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className={`text-sm font-semibold ${tone === 'warn' ? 'text-amber-700' : 'text-gray-900'}`}>{value}</p>
    </div>
  );
}

function CommissionBox({ person, basis, onSaved }) {
  const [value, setValue] = useState(String(person.commissionPercent || ''));
  const [state, setState] = useState('');

  async function save() {
    const clean = value.trim() === '' ? 0 : Number(value);
    if (!Number.isFinite(clean) || clean < 0 || clean > 100) {
      setState('Use 0 to 100');
      return;
    }
    if (clean === person.commissionPercent) return;
    setState('Saving…');
    try {
      await setStaffCommission(person.id, clean);
      setState('Saved');
      onSaved();
    } catch (err) {
      setState(err.message);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 px-3 py-2">
      <label className="text-xs text-gray-600" htmlFor={`c-${person.id}`}>
        Commission on {basis === 'profit' ? 'profit' : 'sales'}
      </label>
      <div className="flex items-center gap-1">
        <input
          id={`c-${person.id}`}
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            setState('');
            setValue(e.target.value);
          }}
          onBlur={save}
          placeholder="0"
          className={`${inputClass} !w-20 !py-1.5 text-right`}
        />
        <span className="text-sm text-gray-500">%</span>
      </div>
      <p className="ml-auto text-sm font-semibold text-gray-900">{formatMoney(person.commission)}</p>
      {state && <p className="w-full text-xs text-gray-500">{state}</p>}
    </div>
  );
}

// Who sold what, who needs a look, and what each person has earned in commission. The administrator only.
export default function StaffPerformancePage() {
  const [range, setRange] = useState(() => presets()[2]);
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    setBusy(true);
    getStaffPerformance({ from: range.from, to: range.to })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeBasis(basis) {
    try {
      await saveCommissionBasis(basis);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function applyCustom(e) {
    e.preventDefault();
    if (!custom.from || !custom.to) return setError('Choose both dates.');
    if (custom.from > custom.to) return setError('The first date must come before the second.');
    setRange({ id: 'custom', label: 'Custom', from: custom.from, to: custom.to });
  }

  if (!data && !error) return <LoadingState />;
  const staff = data ? data.staff : [];
  const flagged = staff.filter((s) => s.flags.length > 0);
  const top = staff[0] && staff[0].revenue > 0 ? staff[0].revenue : 0;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Staff performance" subtitle="Who sold what, who needs a look, and commission." backHref="/dashboard/staffs" backLabel="Back to staffs" />
      <ErrorBanner message={error} />

      <div className="mb-4 flex flex-wrap gap-2">
        {presets().map((p) => (
          <button key={p.id} type="button" onClick={() => setRange(p)} className={`rounded-full border px-3.5 py-1.5 text-sm transition ${range.id === p.id ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}`}>
            {p.label}
          </button>
        ))}
      </div>
      <form onSubmit={applyCustom} className="mb-6 flex flex-wrap items-center gap-2 text-sm text-gray-600">
        <span>or from</span>
        <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className={`${inputClass} !w-auto !py-1.5`} />
        <span>to</span>
        <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className={`${inputClass} !w-auto !py-1.5`} />
        <button type="submit" className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50">Show</button>
      </form>

      {data && (
        <div className={busy ? 'opacity-60 transition' : 'transition'}>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Sales" value={data.totals.sales.toLocaleString()} />
            <Stat label="Sold" value={formatMoney(data.totals.revenue)} />
            <Stat label="Commission to pay" value={formatMoney(data.totals.commission)} />
            <Stat label="People to look at" value={String(data.totals.flagged)} tone={data.totals.flagged > 0 ? 'warn' : undefined} />
          </div>

          <section className={`${cardClass} mb-6 p-5`}>
            <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Icon name="eye" className="h-4 w-4" /> Worth a look
            </h2>
            {flagged.length === 0 ? (
              <p className="text-sm text-gray-500">Nothing unusual in this period. Returns, credit sales and stock write-offs all look normal.</p>
            ) : (
              <>
                <p className="mb-3 text-xs text-gray-500">These are hints, not proof. There can be a good reason, so ask first.</p>
                <div className="space-y-3">
                  {flagged.map((s) => (
                    <div key={s.id} className="rounded-xl bg-amber-50 p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <Avatar name={s.name} photoUrl={s.photoUrl} size="xs" />
                        <p className="text-sm font-semibold text-gray-900">{s.name}</p>
                      </div>
                      <ul className="space-y-1">
                        {s.flags.map((f) => (
                          <li key={f.key} className="text-sm text-amber-900">
                            <span className="font-medium">{f.title}.</span> {f.detail}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className={`${cardClass} mb-6 p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-gray-900">Commission is worked out on</h2>
              <div className="inline-flex rounded-lg border border-gray-300 p-0.5 text-sm">
                {[
                  ['sales', 'What they sold'],
                  ['profit', 'Profit made'],
                ].map(([id, label]) => (
                  <button key={id} type="button" onClick={() => changeBasis(id)} className={`rounded-md px-3 py-1.5 transition ${data.basis === id ? 'bg-gray-900 text-white' : 'text-gray-600'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 text-xs text-gray-500">Set each person&rsquo;s percentage below. It is counted on the period you chose, after returns. Profit is an estimate: the sales minus what the items cost and any delivery you paid.</p>
          </section>

          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Leaderboard</h2>
          <div className="space-y-3">
            {staff.map((s, i) => (
              <div key={s.id} className={`${cardClass} p-4`}>
                <div className="flex items-center gap-3">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === 0 && s.revenue > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>{i + 1}</span>
                  <Avatar name={s.name} photoUrl={s.photoUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">
                      {s.name}
                      {s.role === 'owner' && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">You</span>}
                      {!s.active && <span className="ml-2 text-[11px] text-gray-400">(removed)</span>}
                    </p>
                    {s.jobTitle && <p className="truncate text-xs text-gray-500">{s.jobTitle}</p>}
                  </div>
                  <p className="text-base font-semibold text-gray-900">{formatMoney(s.revenue)}</p>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-gray-900" style={{ width: `${top > 0 ? Math.max((s.revenue / top) * 100, s.revenue > 0 ? 3 : 0) : 0}%` }} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Sales" value={`${s.sales} (${s.units} items)`} />
                  <Stat label="Est. profit" value={formatMoney(s.profit)} />
                  <Stat label="Returns" value={s.returns.count > 0 ? `${s.returns.count} (${formatMoney(s.returns.value)})` : 'None'} tone={s.flags.some((f) => f.key === 'returns') ? 'warn' : undefined} />
                  <Stat label="Not fully paid" value={s.credit.count > 0 ? `${s.credit.count} (${formatMoney(s.credit.value)})` : 'None'} tone={s.flags.some((f) => f.key === 'credit') ? 'warn' : undefined} />
                </div>
                {s.writeOffs.count > 0 && <p className={`mt-2 text-xs ${s.flags.some((f) => f.key === 'writeoffs') ? 'text-amber-700' : 'text-gray-500'}`}>Stock written off: {s.writeOffs.count}{s.writeOffs.value > 0 ? ` (${formatMoney(s.writeOffs.value)})` : ''}</p>}
                <div className="mt-3">
                  <CommissionBox key={`${s.id}-${data.basis}-${range.from}-${range.to}-${s.commissionPercent}`} person={s} basis={data.basis} onSaved={load} />
                </div>
              </div>
            ))}
            {staff.length === 0 && <p className="text-sm text-gray-500">No staff yet. <Link href="/dashboard/staffs" className="text-primary underline">Add your team</Link> to see how each person does.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
