'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { getSharedReport } from '@/lib/api';
import ReportView from '@/components/ReportView';
import { LoadingState } from '@/components/ui';

// What a bank, the tax office or anyone else sees when the business owner shares the report with them. No sign-in: the link is the key.
export default function SharedReportPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSharedReport(token)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="min-h-screen bg-gray-100 px-3 py-6 sm:px-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-4xl items-center justify-between font-sans print:hidden">
        <p className="text-sm font-semibold tracking-tight text-gray-700">LogBase</p>
        {data && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded border border-gray-400 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Print or save as PDF
          </button>
        )}
      </div>
      {error ? (
        <div className="mx-auto max-w-xl border border-gray-300 bg-white p-8 text-center font-serif">
          <p className="text-lg font-bold uppercase tracking-wider text-gray-900">Report not available</p>
          <p className="mt-3 text-sm text-gray-700">{error}</p>
          <p className="mt-2 text-sm text-gray-700">Please ask the business owner for a new link.</p>
        </div>
      ) : !data ? (
        <LoadingState label="Opening the report…" />
      ) : (
        <ReportView
          report={data.report}
          meta={{
            reference: data.reference,
            sharedWith: data.sharedWith,
            purpose: data.purpose,
            expiresAt: data.expiresAt,
            approvedBy: data.approvedBy,
            approvedAt: data.approvedAt,
          }}
        />
      )}
    </main>
  );
}
