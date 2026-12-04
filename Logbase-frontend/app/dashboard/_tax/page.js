'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadTaxExport, getCashClose, getTaxSummary, listCashCloses, saveCashClose } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { categoryLabel, dayInput } from '@/lib/expenses';
import { TAX_PERIODS, dayLabel, monthLabel, percentText, rangeQuery, taxPeriodRange } from '@/lib/records';
import PageHeader from '@/components/PageHeader';
import { BarList, SegmentBar, SERIES_PURCHASES, SERIES_SALES } from '@/components/charts';
import { notifySuccess } from '@/lib/feedback';
import { ErrorBanner, Field, LoadingState, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

// What the business recorded, set out so it is easy to file, and the daily cash count that keeps cash sales honest.
// Administrator only. The figures add up what was recorded: they are a record summary, not a tax calculation.
export default function TaxPage() {
  return (
    <>
      <PageHeader
        title="Tax & cash"
        subtitle="Count your cash each day against what you recorded, and see the period's figures in one place when it is time to file. Only you can see this page."
      />
      <CashClose />
      <PeriodSummary />
    </>
  );
}

function CashClose() {
  const [day, setDay] = useState(() => dayInput());
  const [figures, setFigures] = useState(null);
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setLoading(true);
    try {
      const [f, closes] = await Promise.all([getCashClose(day), listCashCloses(14)]);
      if (ticket !== latest.current) return;
      setFigures(f);
      setRecent(closes.closes || []);
      setCounted(f.closed ? String(f.closed.countedCash) : '');
      setNote(f.closed ? f.closed.note || '' : '');
      setError('');
    } catch (err) {
      if (ticket === latest.current) setError(err.message);
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [day]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (counted === '' || Number(counted) < 0) return setError('Enter the cash you counted (0 or more).');
    setSaving(true);
    try {
      const result = await saveCashClose({ date: day, countedCash: Number(counted), note: note.trim() || undefined });
      const diff = result.closed.difference;
      notifySuccess('Cash counted', diff === 0 ? 'Matches your records' : diff < 0 ? `${formatMoney(-diff)} short` : `${formatMoney(diff)} over`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const closed = figures && figures.closed;
  const diff = closed ? closed.difference : null;

  return (
    <section className={`${cardClass} mb-6 p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Daily cash count</h2>
          <p className="text-sm text-gray-500">Count the cash you have, then see whether it matches what you recorded.</p>
        </div>
        <input type="date" max={dayInput()} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className={`${inputClass} w-auto`} aria-label="Day to count" />
      </div>
      <ErrorBanner message={error} />
      {loading && !figures ? (
        <LoadingState label="Loading…" />
      ) : figures ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-gray-500">Cash collected from sales</dt><dd className="font-medium text-gray-900">{formatMoney(figures.cashSales)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Cash paid out on expenses</dt><dd className="font-medium text-gray-900">− {formatMoney(figures.cashExpenses)}</dd></div>
            <div className="flex justify-between border-t border-gray-100 pt-1.5"><dt className="font-medium text-gray-700">Cash your records say you should have</dt><dd className="font-semibold text-gray-900" data-testid="expected-cash">{formatMoney(figures.expectedCash)}</dd></div>
            <p className="pt-1 text-xs text-gray-400">
              Also recorded that day: {formatMoney(figures.transferSales)} by transfer{figures.cardSales ? `, ${formatMoney(figures.cardSales)} by card` : ''}. These are not counted as cash.
              Cash you started the day with, and debts customers paid back, are not included: count only the cash from today’s sales and spending.
            </p>
          </dl>
          <form onSubmit={submit} className="space-y-3" noValidate>
            <Field label="Cash you counted (₦)" hint="The cash taken today, not counting what you started the day with.">
              <input type="number" inputMode="decimal" min="0" step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} className={inputClass} aria-label="Cash counted" placeholder="0.00" />
            </Field>
            <Field label="Note (optional)">
              <input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} aria-label="Note" placeholder="e.g. ₦2,000 given to the dispatch rider" />
            </Field>
            <button type="submit" disabled={saving} className={primaryButtonClass}>
              {saving ? 'Saving…' : closed ? 'Update the count' : 'Save the count'}
            </button>
            {closed && (
              <p
                role="status"
                className={`rounded-lg px-3 py-2 text-sm ${diff === 0 ? 'bg-green-50 text-green-700' : diff < 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}
              >
                {diff === 0 ? 'Your cash matches your records.' : diff < 0 ? `${formatMoney(-diff)} is missing from the cash.` : `You have ${formatMoney(diff)} more than your records say.`}
              </p>
            )}
          </form>
        </div>
      ) : null}

      {recent.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-900">Recent counts</h3>
          <ul className="divide-y divide-gray-100 text-sm">
            {recent.map((c) => (
              <li key={c.day} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <button type="button" onClick={() => setDay(c.day)} className="text-left font-medium text-gray-800 hover:text-primary">
                  {dayLabel(c.day)}
                </button>
                <span className="text-gray-500">
                  counted {formatMoney(c.countedCash)} of {formatMoney(c.expectedCash)}
                </span>
                <span className={c.difference === 0 ? 'text-green-700' : c.difference < 0 ? 'text-red-600' : 'text-amber-700'}>
                  {c.difference === 0 ? 'Matched' : c.difference < 0 ? `${formatMoney(-c.difference)} short` : `${formatMoney(c.difference)} over`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function PeriodSummary() {
  const [period, setPeriod] = useState('month');
  const initial = taxPeriodRange('month');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const latest = useRef(0);

  function choose(next) {
    setPeriod(next);
    if (next !== 'custom') {
      const r = taxPeriodRange(next);
      setFrom(r.from);
      setTo(r.to);
    }
  }

  const query = rangeQuery({ from, to });

  useEffect(() => {
    if (!from || !to || from > to) return undefined;
    const ticket = ++latest.current;
    setLoading(true);
    getTaxSummary(query)
      .then((result) => {
        if (ticket !== latest.current) return;
        setData(result);
        setError('');
      })
      .catch((err) => ticket === latest.current && setError(err.message))
      .finally(() => ticket === latest.current && setLoading(false));
    return undefined;
  }, [query, from, to]);

  async function download() {
    setError('');
    setDownloading(true);
    try {
      await downloadTaxExport(query);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  }

  const s = data && data.sales;
  const cats = data ? Object.entries(data.expenses.byCategory).sort((a, z) => z[1] - a[1]) : [];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Figures for filing</h2>
        <button type="button" onClick={download} disabled={downloading || !data} className={secondaryButtonClass}>
          {downloading ? 'Preparing…' : 'Download for filing (Excel / CSV)'}
        </button>
      </div>
      <div className={`${cardClass} mb-4 flex flex-wrap items-end gap-3 p-4`}>
        <Field label="Period">
          <select value={period} onChange={(e) => choose(e.target.value)} className={inputClass} aria-label="Period">
            {TAX_PERIODS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input type="date" max={dayInput()} value={from} onChange={(e) => { setPeriod('custom'); setFrom(e.target.value); }} className={inputClass} aria-label="From" />
        </Field>
        <Field label="To">
          <input type="date" max={dayInput()} value={to} onChange={(e) => { setPeriod('custom'); setTo(e.target.value); }} className={inputClass} aria-label="To" />
        </Field>
      </div>
      {from > to && <ErrorBanner message="The start date must come before the end date." />}
      <ErrorBanner message={error} />

      {loading && !data ? (
        <LoadingState label="Adding up your records…" />
      ) : data ? (
        <div className={loading ? 'opacity-60' : ''}>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Sales recorded" value={formatMoney(s.revenue)} sub={`${s.lines} sale entries`} />
            <Stat label="Money collected" value={formatMoney(s.collected)} sub={`${formatMoney(s.creditOutstanding)} still owed by customers`} />
            <Stat label="Bought and spent" value={formatMoney(data.purchases.total + data.purchases.delivery + data.expenses.total)} sub={`${formatMoney(data.purchases.total + data.purchases.delivery)} stock, ${formatMoney(data.expenses.total)} other`} />
            <Stat label="Sales minus costs" value={formatMoney(data.net)} sub="Before any tax is worked out" />
          </div>

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <section className={`${cardClass} p-4 sm:p-5`}>
              <h3 className="mb-3 text-sm font-semibold text-gray-900">How customers paid</h3>
              <SegmentBar
                segments={[
                  { label: 'Cash', value: s.byMethod.cash, display: formatMoney(s.byMethod.cash), color: SERIES_SALES },
                  { label: 'Transfer', value: s.byMethod.transfer, display: formatMoney(s.byMethod.transfer), color: SERIES_PURCHASES },
                  { label: 'Card / POS', value: s.byMethod.card, display: formatMoney(s.byMethod.card), color: '#64748b' },
                  { label: 'Other or not stated', value: s.byMethod.other + s.unallocated, display: formatMoney(s.byMethod.other + s.unallocated), color: '#cbd5e1' },
                ]}
              />
              <p className="mt-3 text-xs text-gray-500">
                {s.cashShare === null ? 'No money collected in this period.' : `${percentText(s.cashShare)} of what was collected was cash. Cash left out of the records cannot be shown here, so count and record it every day.`}
              </p>
            </section>
            <section className={`${cardClass} p-4 sm:p-5`}>
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Spending by type</h3>
              <BarList
                color={SERIES_PURCHASES}
                empty="No expenses in this period"
                items={cats.map(([key, value]) => ({ label: categoryLabel(key), value, display: formatMoney(value) }))}
              />
            </section>
          </div>

          <section className={`${cardClass} overflow-x-auto p-4 sm:p-5`}>
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Month by month</h3>
            {data.months.length === 0 ? (
              <p className="text-sm text-gray-500">Nothing recorded in this period.</p>
            ) : (
              <table className="w-full min-w-[32rem] text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-gray-400">
                    <th className="pb-2 font-medium">Month</th>
                    <th className="pb-2 text-right font-medium">Sales</th>
                    <th className="pb-2 text-right font-medium">Purchases</th>
                    <th className="pb-2 text-right font-medium">Expenses</th>
                    <th className="pb-2 text-right font-medium">Sales minus costs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.months.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2 text-gray-700">{monthLabel(m.month)}</td>
                      <td className="py-2 text-right">{formatMoney(m.revenue)}</td>
                      <td className="py-2 text-right">{formatMoney(m.purchases)}</td>
                      <td className="py-2 text-right">{formatMoney(m.expenses)}</td>
                      <td className="py-2 text-right font-medium text-gray-900">{formatMoney(m.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <p className="mt-3 text-xs text-gray-400">
            {data.note} Check the figures with your accountant or the tax office before you file.
          </p>
        </div>
      ) : null}
    </>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className={`${cardClass} p-4`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className="tabular mt-1 text-xl font-semibold text-gray-900">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}
