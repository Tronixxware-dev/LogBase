'use client';

import { useState } from 'react';
import PageHeader from '@/components/PageHeader';
import CopyButton from '@/components/admin/CopyButton';
import { Badge, EmptyState, ErrorBanner, LoadingState, inputClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { adminAgentWithdrawals, adminPayAgentWithdrawal, adminRejectAgentWithdrawal } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { notifySuccess } from '@/lib/feedback';
import { Panel, StatCard, useLoad } from '@/components/admin/ui';

const TABS = [
  { key: 'pending', label: 'Waiting' },
  { key: 'paid', label: 'Paid' },
  { key: 'rejected', label: 'Turned down' },
];

// What the Sales Agents asked to withdraw. Nothing is sent from here: send the money to the account shown with your own bank
// app, then tap "I sent it" so the agent's balance is settled. Turn a request down (with a reason) if something is wrong.
export default function AdminAgentWithdrawalsPage() {
  const [tab, setTab] = useState('pending');
  const { data, error, loading, reload } = useLoad(() => adminAgentWithdrawals(tab), [tab]);
  const [open, setOpen] = useState(null); // { id, mode: 'pay' | 'reject' }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  function start(id, mode) {
    setOpen({ id, mode });
    setText('');
    setProblem('');
  }

  async function submit(w) {
    setProblem('');
    setBusy(true);
    try {
      if (open.mode === 'pay') {
        await adminPayAgentWithdrawal(w._id, text.trim());
        notifySuccess('Marked as paid', `${formatMoney(w.amount)} to ${w.agentName}`);
      } else {
        await adminRejectAgentWithdrawal(w._id, text.trim());
        notifySuccess('Request turned down', `${formatMoney(w.amount)} is back in ${w.agentName}'s balance`);
      }
      setOpen(null);
      await reload({ quiet: true });
    } catch (err) {
      setProblem(err.message || 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Agent withdrawals" subtitle="Sales Agents can ask to withdraw what they earned, once a day. Send the money, then mark it paid here." backHref="/admin/agents" backLabel="All Sales Agents" />

      {data && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
          <StatCard label="Waiting to be paid" value={data.pending.count} tone={data.pending.count > 0 ? 'amber' : 'gray'} />
          <StatCard label="Total waiting" value={formatMoney(data.pending.amount)} tone={data.pending.amount > 0 ? 'amber' : 'gray'} />
        </div>
      )}

      <div className="mb-4 flex gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)} className={tab === t.key ? primaryButtonClass : secondaryButtonClass}>
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} />
      {loading && !data ? (
        <LoadingState />
      ) : data && data.items.length === 0 ? (
        <EmptyState message={tab === 'pending' ? 'No withdrawal is waiting. Nice.' : 'Nothing here yet.'} icon="tag" />
      ) : data ? (
        <div className="space-y-4">
          {data.items.map((w) => (
            <Panel key={w._id} title={`${w.agentName}${w.agentNo ? ` · ${w.agentNo}` : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 text-sm text-gray-700">
                  <p className="text-2xl font-bold text-gray-900">{formatMoney(w.amount)}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Asked {formatDateTime(w.createdAt)} · {w.lines} earning{w.lines === 1 ? '' : 's'}
                    {w.agentPhone ? ` · ${w.agentPhone}` : ''}
                  </p>
                  <dl className="mt-3 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <dt className="text-gray-500">Bank</dt>
                      <dd className="font-medium text-gray-900">{w.bankName}</dd>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <dt className="text-gray-500">Account number</dt>
                      <dd className="font-mono font-semibold tracking-wider text-gray-900">{w.accountNumber}</dd>
                      <CopyButton text={w.accountNumber}>Copy</CopyButton>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <dt className="text-gray-500">Account name</dt>
                      <dd className="font-medium text-gray-900">{w.accountName}</dd>
                    </div>
                  </dl>
                  {w.status === 'paid' && (
                    <p className="mt-3 text-xs text-gray-500">
                      Paid {formatDateTime(w.handledAt)} by {w.handledByEmail}
                      {w.reference ? ` · ref ${w.reference}` : ''}
                    </p>
                  )}
                  {w.status === 'rejected' && (
                    <p className="mt-3 text-xs text-gray-500">
                      Turned down {formatDateTime(w.handledAt)}: {w.reason}
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  {w.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => start(w._id, 'pay')} className={primaryButtonClass}>
                        I sent it
                      </button>
                      <button type="button" onClick={() => start(w._id, 'reject')} className={secondaryButtonClass}>
                        Turn down
                      </button>
                    </div>
                  ) : (
                    <Badge tone={w.status === 'paid' ? 'green' : 'red'}>{w.status === 'paid' ? 'Paid' : 'Turned down'}</Badge>
                  )}
                </div>
              </div>

              {open && open.id === w._id && (
                <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                  <p className="text-sm text-gray-700">
                    {open.mode === 'pay' ? (
                      <>
                        Confirm that you sent <span className="font-semibold">{formatMoney(w.amount)}</span> to {w.accountName} ({w.bankName}). The agent is emailed and these earnings are marked paid.
                      </>
                    ) : (
                      <>The {formatMoney(w.amount)} goes back to the agent&apos;s balance, they are emailed your reason, and they can ask again.</>
                    )}
                  </p>
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={open.mode === 'pay' ? 80 : 200}
                    className={inputClass}
                    placeholder={open.mode === 'pay' ? 'Transfer reference (optional)' : 'Reason, e.g. The account name does not match'}
                  />
                  <ErrorBanner message={problem} />
                  <div className="flex gap-2">
                    <button type="button" disabled={busy || (open.mode === 'reject' && text.trim().length < 3)} onClick={() => submit(w)} className={primaryButtonClass}>
                      {busy ? 'Saving…' : open.mode === 'pay' ? `Yes, ${formatMoney(w.amount)} was sent` : 'Turn it down'}
                    </button>
                    <button type="button" onClick={() => setOpen(null)} className={secondaryButtonClass}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </Panel>
          ))}
        </div>
      ) : null}
    </>
  );
}
