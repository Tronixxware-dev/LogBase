'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listCustomers } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import PageHeader from '@/components/PageHeader';
import DataTable from '@/components/DataTable';
import Avatar from '@/components/Avatar';
import FilterBar from '@/components/FilterBar';
import RemindButton from '@/components/RemindButton';
import { isDue, reminderLabel } from '@/lib/reminders';
import { Badge, EmptyState, ErrorBanner, ListTotal, LoadingState, cardClass } from '@/components/ui';

// Customers who owe the business money (sales on credit or part paid), biggest debt first. Open one to record a payment.
export default function CreditPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState('owing');
  const [remind, setRemind] = useState('all'); // 'all' or 'due' (not reminded for a week)

  useEffect(() => {
    listCustomers()
      .then((data) => setCustomers(data.customers || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const owing = useMemo(() => customers.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance), [customers]);
  const withCredit = useMemo(() => customers.filter((c) => c.balance < 0).sort((a, b) => a.balance - b.balance), [customers]);
  const totalOwed = owing.reduce((sum, c) => sum + c.balance, 0);
  const totalCredit = withCredit.reduce((sum, c) => sum - c.balance, 0);

  const dueCount = useMemo(() => owing.filter(isDue).length, [owing]);

  function reminded(update) {
    setCustomers((list) => list.map((c) => (c._id === update._id ? { ...c, ...update } : c)));
  }

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = view === 'owing' ? (remind === 'due' ? owing.filter(isDue) : owing) : withCredit;
    if (!q) return list;
    return list.filter((c) => [c.name, c.phone].some((v) => v && String(v).toLowerCase().includes(q)));
  }, [view, remind, owing, withCredit, search]);

  const columns = [
    {
      key: 'name',
      label: 'Customer',
      render: (c) => (
        <span className="inline-flex items-center gap-3">
          <Avatar name={c.name} tone="primary" />
          <span className="font-medium text-gray-900">{c.name}</span>
        </span>
      ),
    },
    { key: 'phone', label: 'Phone' },
    {
      key: 'balance',
      label: view === 'owing' ? 'Owes' : 'Store credit',
      render: (c) =>
        c.balance > 0 ? <Badge tone="red">{formatMoney(c.balance)} owed</Badge> : <Badge tone="teal">{formatMoney(-c.balance)} credit</Badge>,
    },
    ...(view === 'owing'
      ? [
          {
            key: 'remind',
            label: 'Reminder',
            render: (c) => (
              <span className="flex flex-wrap items-center gap-2">
                <RemindButton customer={c} onReminded={reminded} compact />
                <span className={`text-xs ${isDue(c) ? 'text-amber-700' : 'text-gray-500'}`}>{reminderLabel(c)}</span>
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader title="Credit" subtitle="Customers who owe you money, and customers with store credit. Tap Remind to send a reminder on WhatsApp, or open a customer to record a payment." />
      <ErrorBanner message={error} />

      {!loading && (
        <div className="mb-5 grid max-w-xl grid-cols-2 gap-3">
          <div className={`${cardClass} p-4`}>
            <p className="text-xs text-gray-400">Total owed to you</p>
            <p className="mt-1 text-xl font-semibold text-gray-900">{formatMoney(totalOwed)}</p>
            <p className="text-xs text-gray-400">
              {owing.length} customer{owing.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className={`${cardClass} p-4`}>
            <p className="text-xs text-gray-400">Store credit you hold</p>
            <p className="mt-1 text-xl font-semibold text-gray-900">{formatMoney(totalCredit)}</p>
            <p className="text-xs text-gray-400">
              {withCredit.length} customer{withCredit.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      )}

      {customers.length > 0 && (
        <FilterBar
          search={{ value: search, onChange: setSearch, placeholder: 'Search name or phone', label: 'Search customers' }}
          filters={[
            {
              key: 'view',
              label: 'Show',
              value: view,
              onChange: setView,
              options: [
                { value: 'owing', label: 'Owing you' },
                { value: 'credit', label: 'Holding store credit' },
              ],
            },
            ...(view === 'owing'
              ? [
                  {
                    key: 'remind',
                    label: 'Reminders',
                    value: remind,
                    onChange: setRemind,
                    options: [
                      { value: 'all', label: 'Everyone' },
                      { value: 'due', label: `Not reminded this week (${dueCount})` },
                    ],
                  },
                ]
              : []),
          ]}
        />
      )}

      {loading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState icon="credit" message={view === 'owing' ? (search ? 'No customer matches.' : 'Nobody owes you anything right now.') : search ? 'No customer matches.' : 'No customer has store credit.'} />
      ) : (
        <>
          <ListTotal count={rows.length} noun="customer" />
          <DataTable columns={columns} rows={rows} onRowClick={(c) => router.push(`/dashboard/customers/${c._id}`)} />
        </>
      )}
    </>
  );
}
