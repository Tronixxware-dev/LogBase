'use client';

import { useState } from 'react';
import { Badge, ErrorBanner, Field, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { notifySuccess } from '@/lib/feedback';
import { requestAgentWithdrawal, saveAgentBank } from '@/lib/api';
import { useAgent } from '@/components/agent/AgentData';
import { Card, Empty, Note, PageTitle, Stat, TYPE_LABEL, plural } from '@/components/agent/parts';

const NIGERIAN_BANKS = ['Access Bank', 'Citibank', 'Ecobank', 'Fidelity Bank', 'First Bank', 'FCMB', 'GTBank', 'Heritage Bank', 'Keystone Bank', 'Kuda', 'Moniepoint', 'OPay', 'PalmPay', 'Polaris Bank', 'Providus Bank', 'Stanbic IBTC', 'Sterling Bank', 'UBA', 'Union Bank', 'Unity Bank', 'Wema Bank', 'Zenith Bank'];

// Where withdrawals are sent: shown as a line, with a form to add or change it.
function BankAccount({ account, onSaved }) {
  const [editing, setEditing] = useState(!account);
  const [form, setForm] = useState({ bankName: account ? account.bankName : '', accountNumber: account ? account.accountNumber : '', accountName: account ? account.accountName : '' });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setProblem('');
    setSaving(true);
    try {
      await saveAgentBank(form);
      notifySuccess('Bank account saved', `${form.bankName}, ${form.accountNumber.replace(/\D/g, '').slice(-4).padStart(10, '•')}`);
      setEditing(false);
      await onSaved();
    } catch (err) {
      setProblem(err.message || 'Could not save the account');
    } finally {
      setSaving(false);
    }
  }

  if (!editing && account) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-xl bg-gray-50 px-3 py-3 text-sm">
        <div className="min-w-0">
          <p className="text-xs text-gray-500">Your withdrawals go to</p>
          <p className="font-medium text-gray-900">
            {account.bankName} · <span className="tabular">{account.accountNumber}</span>
          </p>
          <p className="truncate text-xs text-gray-500">{account.accountName}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="shrink-0 text-sm font-medium text-teal-700 underline">
          Change
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <p className="text-sm text-gray-600">{account ? 'Change the account your withdrawals go to.' : 'Add your bank account. Your withdrawals are sent here.'}</p>
      <Field label="Bank">
        <input list="agent-banks" value={form.bankName} onChange={set('bankName')} required maxLength={60} className={inputClass} placeholder="e.g. GTBank, Opay, Moniepoint" autoComplete="off" />
        <datalist id="agent-banks">
          {NIGERIAN_BANKS.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </Field>
      <Field label="Account number">
        <input value={form.accountNumber} onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value.replace(/\D/g, '').slice(0, 10) }))} required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} className={inputClass} placeholder="10 digits" autoComplete="off" />
      </Field>
      <Field label="Name on the account" hint="Exactly as the bank has it, or the transfer can fail.">
        <input value={form.accountName} onChange={set('accountName')} required maxLength={80} className={inputClass} placeholder="e.g. Amaka Obi" autoComplete="off" />
      </Field>
      <ErrorBanner message={problem} />
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? 'Saving…' : 'Save account'}
        </button>
        {account && (
          <button type="button" onClick={() => setEditing(false)} className={secondaryButtonClass}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

const WD_TONE = { pending: 'amber', paid: 'green', rejected: 'red' };
const WD_LABEL = { pending: 'Being paid', paid: 'Paid', rejected: 'Not paid' };

// Withdraw what you have earned: any day, once a day. The Programme Desk sends the money to your bank account.
function WithdrawCard({ data, reload }) {
  const { withdraw, withdrawals } = data;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function ask() {
    setProblem('');
    setBusy(true);
    try {
      const res = await requestAgentWithdrawal();
      notifySuccess('Withdrawal requested', `${formatMoney(res.amount)} is on its way to your bank account`);
      setConfirm(false);
      await reload({ quiet: true });
    } catch (err) {
      setProblem(err.message || 'The withdrawal could not be requested');
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Withdraw your money">
      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Available to withdraw</p>
          <p className="tabular mt-1 text-3xl font-semibold text-gray-900">{formatMoney(withdraw.available)}</p>
          {withdraw.pending > 0 && <p className="mt-1 text-xs text-amber-700">{formatMoney(withdraw.pending)} is already being paid to you.</p>}
        </div>

        <BankAccount key={withdraw.account ? 'saved' : 'new'} account={withdraw.account} onSaved={() => reload({ quiet: true })} />

        <ErrorBanner message={problem} />
        {confirm ? (
          <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-3">
            <p className="text-sm text-teal-900">
              Withdraw <span className="font-semibold">{formatMoney(withdraw.available)}</span> to {withdraw.account.bankName} ({withdraw.account.accountNumber}, {withdraw.account.accountName})? You can ask once a day.
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={ask} className={primaryButtonClass}>
                {busy ? 'Sending…' : 'Yes, withdraw'}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirm(false)} className={secondaryButtonClass}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button type="button" disabled={!withdraw.canWithdraw} onClick={() => setConfirm(true)} className={`${primaryButtonClass} w-full sm:w-auto`}>
              Withdraw {withdraw.canWithdraw ? formatMoney(withdraw.available) : ''}
            </button>
            {withdraw.blocked && <p className="mt-2 text-xs text-gray-500">{withdraw.blocked}</p>}
          </div>
        )}

        {withdrawals.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Your withdrawals</p>
            <ul className="divide-y divide-gray-100">
              {withdrawals.map((w) => (
                <li key={w._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">{formatDateTime(w.createdAt)}</p>
                    <p className="truncate text-xs text-gray-500">
                      {w.bankName} {w.accountNumber}
                      {w.status === 'rejected' && w.reason ? ` · ${w.reason}` : ''}
                      {w.status === 'paid' && w.reference ? ` · ref ${w.reference}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular text-sm font-semibold text-gray-900">{formatMoney(w.amount)}</p>
                    <div className="mt-1">
                      <Badge tone={WD_TONE[w.status]}>{WD_LABEL[w.status]}</Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

function MoneyTab({ data, reload }) {
  const { totals, earnings, payouts } = data;
  const types = [
    ['New Shop Bonus', totals.byType.new_shop],
    ['Renewals', totals.byType.renewal],
    ['Weekly bonuses', totals.byType.weekly],
    ['Milestones', totals.byType.milestone],
    ...(totals.byType.adjustment ? [['Corrections', totals.byType.adjustment]] : []),
  ];
  const top = Math.max(1, ...types.map(([, v]) => Math.abs(v || 0)));
  return (
    <div className="space-y-4">
      <WithdrawCard data={data} reload={reload} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Total earned" value={formatMoney(totals.earned)} sub={totals.held > 0 ? `${formatMoney(totals.held)} held until ${formatDate(totals.nextPayableOn)}` : 'all time'} />
        <Stat label="Being paid" value={formatMoney(data.withdraw.pending)} sub={data.withdraw.pending > 0 ? 'withdrawal on its way' : 'nothing waiting'} />
        <div className="col-span-2 sm:col-span-1">
          <Stat label="Paid to you" value={formatMoney(totals.paid)} sub="all time" />
        </div>
      </div>

      <Card title="Where your money comes from">
        <ul className="space-y-3">
          {types.map(([label, value]) => (
            <li key={label}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="text-gray-600">{label}</span>
                <span className="tabular font-semibold text-gray-900">{formatMoney(value || 0)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.max(0, Math.min(100, ((value || 0) / top) * 100))}%` }} />
              </div>
            </li>
          ))}
        </ul>
        {totals.pending > 0 && (
          <Note>
            + {formatMoney(totals.pending)} more if your {plural(totals.pendingShops, 'getting-started shop')} get{totals.pendingShops === 1 ? 's' : ''} going.
          </Note>
        )}
      </Card>

      <Card title="Your earnings">
        {earnings.length === 0 ? (
          <Empty>Nothing earned yet. You earn the New Shop Bonus when a shop you registered pays and gets going.</Empty>
        ) : (
          <ul className="divide-y divide-gray-100">
            {earnings.map((e, i) => (
              <li key={e._id || i} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{TYPE_LABEL[e.type] || e.type}</p>
                  <p className="truncate text-xs text-gray-500">
                    {[e.businessName || e.note, e.type === 'renewal' && e.ratePercent ? `${e.ratePercent}% of ${formatMoney(e.paymentAmount)}` : ''].filter(Boolean).join(' · ') || ' '}
                  </p>
                  <p className="text-[11px] text-gray-400">{formatDateTime(e.earnedAt)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`tabular text-sm font-semibold ${e.amount < 0 ? 'text-red-600' : 'text-gray-900'}`}>{formatMoney(e.amount)}</p>
                  <div className="mt-1">
                    <Badge tone={e.status === 'paid' ? 'green' : 'amber'}>{e.status === 'paid' ? `Paid${e.paidAt ? ` ${formatDate(e.paidAt)}` : ''}` : e.status === 'requested' ? 'Being paid' : e.onHold ? `Payable ${formatDate(e.payableOn)}` : 'Ready to withdraw'}</Badge>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Payments sent to you">
        {payouts.length === 0 ? (
          <Empty>No payments have been sent to you yet.</Empty>
        ) : (
          <ul className="divide-y divide-gray-100">
            {payouts.map((p, i) => (
              <li key={p._id || i} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{formatDateTime(p.createdAt)}</p>
                  {p.note && <p className="truncate text-xs text-gray-500">{p.note}</p>}
                </div>
                <p className="tabular shrink-0 text-sm font-semibold text-gray-900">{formatMoney(p.amount)}</p>
              </li>
            ))}
          </ul>
        )}
        <Note>
          Everything you earn is yours to withdraw straight away, once a day. The Programme Desk sends the money to your bank account and marks it paid. If a shop you registered is refunded, its bonus is taken back.
        </Note>
      </Card>
    </div>
  );
}

export default function AgentMoneyPage() {
  const { data, reload } = useAgent();
  return (
    <>
      <PageTitle title="Money" subtitle="What you have earned, and your withdrawals. You can withdraw every day." />
      <MoneyTab data={data} reload={reload} />
    </>
  );
}
