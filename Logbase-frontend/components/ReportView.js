import { formatDate, formatMoney } from '@/lib/format';
import { categoryLabel } from '@/lib/expenses';
import { businessTypeLabel } from '@/lib/businessTypes';
import { dayLabel, monthLabel, percentText } from '@/lib/records';

const RULE = '#1f2a44';
const GRID = '#9ca3af';

function Section({ number, title, children }) {
  return (
    <section className="mt-8 break-inside-avoid">
      <h3 className="mb-2 border-b pb-1 text-sm font-bold uppercase tracking-wider" style={{ borderColor: RULE, color: RULE }}>
        {number}. {title}
      </h3>
      {children}
    </section>
  );
}

// A two-column table of label and value
function Particulars({ rows }) {
  return (
    <table className="w-full border-collapse text-sm" style={{ borderColor: GRID }}>
      <tbody>
        {rows
          .filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== '')
          .map(([label, value]) => (
            <tr key={label}>
              <th scope="row" className="w-2/5 border bg-gray-50 px-3 py-1.5 text-left font-semibold text-gray-800" style={{ borderColor: GRID }}>
                {label}
              </th>
              <td className="border px-3 py-1.5 text-gray-900" style={{ borderColor: GRID }}>
                {value}
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

function DataTable({ head, rows, foot, align = [] }) {
  const cls = (i) => (align[i] === 'right' ? 'text-right' : 'text-left');
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ borderColor: GRID }}>
        <thead>
          <tr className="bg-gray-100">
            {head.map((h, i) => (
              <th key={h} className={`border px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-gray-800 ${cls(i)}`} style={{ borderColor: GRID }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((cell, i) => (
                <td key={i} className={`border px-3 py-1.5 text-gray-900 ${cls(i)}`} style={{ borderColor: GRID }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="bg-gray-100 font-bold">
              {foot.map((cell, i) => (
                <td key={i} className={`border px-3 py-1.5 text-gray-900 ${cls(i)}`} style={{ borderColor: GRID }}>
                  {cell}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

const money = (n) => (Number(n) ? formatMoney(n) : '–');

// The Business Record Report, written as a formal document. The owner sees it as a preview and the recipient sees it on the shared link.
// It holds no customer names, phone numbers, product names or staff names.
//   meta: { preview?, reference?, sharedWith?, purpose?, expiresAt?, approvedBy?, approvedAt?, ownerName? }
export default function ReportView({ report, meta = {} }) {
  if (!report) return null;
  const { business: b, period, trading: t, money: m, costs: c, months, discipline: d } = report;
  const methods = [
    ['Cash', m.cash],
    ['Bank transfer', m.transfer],
    ['Card / POS', m.card],
    ['Other or not stated', m.other],
  ];
  const methodTotal = methods.reduce((s, [, v]) => s + v, 0);
  const categories = Object.entries(c.expensesByCategory || {}).sort((a, z) => z[1] - a[1]);
  const total = (key) => months.reduce((s, x) => s + x[key], 0);
  const trend = t.trendPercent;

  return (
    <article
      data-testid="report-view"
      className="relative mx-auto max-w-4xl border bg-white px-6 py-8 font-serif text-gray-900 shadow-sm sm:px-12 sm:py-12 print:border-0 print:p-0 print:shadow-none"
      style={{ borderColor: GRID }}
    >
      {meta.preview && (
        <p className="mb-6 border border-dashed border-amber-500 bg-amber-50 px-3 py-2 text-center font-sans text-xs font-semibold uppercase tracking-wider text-amber-800 print:hidden">
          Preview only. This is how the report will look. It has not been shared.
        </p>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/logo.svg" alt="LogBase" width={56} height={56} className="absolute left-6 top-6 h-12 w-12 sm:left-12 sm:top-10 sm:h-14 sm:w-14" />

      <header className="text-center">
        <p className="pt-14 text-xs font-semibold uppercase tracking-[0.3em] text-gray-500 sm:pt-0">LogBase</p>
        <h2 className="mt-3 text-2xl font-bold uppercase tracking-widest sm:text-3xl" style={{ color: RULE }}>
          Business Record Report
        </h2>
        <p className="mt-1 text-sm italic text-gray-600">Summary of trading activity recorded by the business on the LogBase platform</p>
        <div className="mx-auto mt-4 h-[3px] w-full" style={{ borderTop: `3px double ${RULE}` }} />
      </header>

      <div className="mt-6">
        <Particulars
          rows={[
            ['Reference number', meta.reference || (meta.preview ? 'Issued when the report is shared' : '')],
            ['Date of issue', formatDate(report.generatedAt)],
            ['Prepared for', meta.sharedWith],
            ['Purpose', meta.purpose],
            ['Period covered', `${dayLabel(period.from)} to ${dayLabel(period.to)}`],
            ['Valid until', meta.expiresAt ? formatDate(meta.expiresAt) : ''],
          ]}
        />
      </div>

      <Section number="1" title="Particulars of the business">
        <Particulars
          rows={[
            ['Name of business', b.name],
            ['Type of business', businessTypeLabel(b.type)],
            ['Address', b.address],
            ['Tax Identification Number', b.taxId],
            ['Keeping records on LogBase since', b.usingLogBaseSince ? dayLabel(b.usingLogBaseSince) : ''],
          ]}
        />
      </Section>

      <Section number="2" title="Summary of recorded trading">
        <Particulars
          rows={[
            ['Total sales recorded', formatMoney(t.salesRecorded)],
            ['Average monthly sales', `${formatMoney(t.averageMonthlySales)} (over ${t.monthsWithSales} month${t.monthsWithSales === 1 ? '' : 's'} with sales)`],
            ['Months with sales recorded', `${t.monthsWithSales} of ${t.monthsInPeriod}`],
            ['Days on which sales were recorded', String(t.daysWithSales)],
            ['Number of sale entries', String(t.saleEntries)],
            ['Number of customers served', String(t.customersServed)],
            ['Sales trend (later half against earlier half)', trend === null ? 'Not shown: fewer than 4 months of records' : `${trend > 0 ? '+' : ''}${trend}%`],
          ]}
        />
      </Section>

      <Section number="3" title="Sales, purchases and expenses by month">
        <DataTable
          align={[null, 'right', 'right', 'right', 'right']}
          head={['Month', 'Sales', 'Purchases', 'Expenses', 'Sales less costs']}
          rows={months.map((x) => [monthLabel(x.month), money(x.revenue), money(x.purchases), money(x.expenses), money(x.net)])}
          foot={['Total', money(total('revenue')), money(total('purchases')), money(total('expenses')), formatMoney(total('net'))]}
        />
      </Section>

      <Section number="4" title="Method of payment">
        <DataTable
          align={[null, 'right', 'right']}
          head={['Method', 'Amount received', 'Share']}
          rows={methods.map(([label, value]) => [label, money(value), methodTotal > 0 ? percentText(Math.round((value / methodTotal) * 100)) : '–'])}
          foot={['Total received', formatMoney(m.collected), percentText(m.collectedPercent) === '—' ? '' : `${m.collectedPercent}% of sales`]}
        />
        <p className="mt-2 text-sm text-gray-700">
          Amount still owed to the business by customers at the date of preparation: <strong>{formatMoney(m.owedByCustomers)}</strong> ({percentText(m.owedPercent)} of sales recorded).
        </p>
      </Section>

      <Section number="5" title="Costs recorded">
        <DataTable
          align={[null, 'right']}
          head={['Item', 'Amount']}
          rows={[['Stock purchased (including delivery)', money(c.stockBought)], ...categories.map(([key, value]) => [categoryLabel(key), money(value)])]}
          foot={['Sales less all costs recorded', formatMoney(c.salesMinusCosts)]}
        />
        {categories.length === 0 && <p className="mt-2 text-sm text-gray-700">No expenses other than stock purchases were recorded in this period.</p>}
      </Section>

      <Section number="6" title="Record-keeping">
        <Particulars
          rows={[
            ['Days with sales recorded, as a share of the period', percentText(d.daysWithSalesPercent)],
            ['Persons who recorded sales', String(d.peopleRecording)],
          ]}
        />
      </Section>

      <Section number="7" title="Basis of preparation">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-gray-800">
          <li>The figures in this report are the totals of sales, purchases and expenses recorded by the business in LogBase for the period shown.</li>
          <li>This report is a record of how the business trades. It is not an audit, a credit assessment or a tax computation, and LogBase gives no opinion on the figures.</li>
          <li>The report contains no names, telephone numbers or addresses of the customers, suppliers or staff of the business.</li>
          <li>The report was released by the owner of the business, who may withdraw access to it at any time. Each access to it is recorded.</li>
        </ol>
      </Section>

      <section className="mt-10 break-inside-avoid">
        <h3 className="mb-3 border-b pb-1 text-sm font-bold uppercase tracking-wider" style={{ borderColor: RULE, color: RULE }}>
          Authorisation
        </h3>
        {meta.approvedBy ? (
          <div className="grid gap-6 text-sm sm:grid-cols-2">
            <div>
              <p className="text-gray-600">Released by the owner of the business</p>
              <p className="mt-6 border-t pt-1 text-base font-semibold italic" style={{ borderColor: GRID }}>
                {meta.approvedBy}
              </p>
              <p className="text-gray-600">Owner, {b.name}</p>
            </div>
            <div>
              <p className="text-gray-600">Date of authorisation</p>
              <p className="mt-6 border-t pt-1 text-base font-semibold" style={{ borderColor: GRID }}>
                {meta.approvedAt ? formatDate(meta.approvedAt) : ''}
              </p>
              <p className="text-gray-600">Authorised electronically on LogBase</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-600">The owner’s name and date of authorisation appear here once the report is shared.</p>
        )}
      </section>

      <footer className="mt-10 border-t pt-3 text-center text-xs text-gray-500" style={{ borderColor: GRID }}>
        {meta.reference ? `Reference ${meta.reference} · ` : ''}Generated by LogBase (mylogbase.com) on {new Date(report.generatedAt).toLocaleString('en-NG')}
      </footer>
    </article>
  );
}
