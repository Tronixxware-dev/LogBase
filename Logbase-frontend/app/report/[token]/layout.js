// A shared Business Record Report must never appear in search results.
export const metadata = {
  title: 'Business record report · LogBase',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ReportLayout({ children }) {
  return children;
}
