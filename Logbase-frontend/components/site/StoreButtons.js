import { APP_LINKS } from '@/lib/site';

// Google Play and App Store buttons. Used on the home page (hero and the download section).
// Google Play always links to the app. The App Store button links once NEXT_PUBLIC_IOS_APP_URL is set (see lib/site.js);
// until then it tells people how to find the app by name, because the iPhone app is already live.
// tone="onDark" is for the dark hero, tone="onLight" for white and grey sections.
const TONES = {
  onDark: 'border border-white/25 bg-white/10 text-white hover:bg-white/15',
  onLight: 'bg-gray-900 text-white hover:bg-gray-800',
};

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M4 3.4v17.2a1 1 0 0 0 1.5.86l14.6-8.6a1 1 0 0 0 0-1.72L5.5 2.54A1 1 0 0 0 4 3.4Z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M16.4 12.6c0-2.4 2-3.5 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.15-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.85-1.6 0-3.1.95-4 2.4-1.7 3-.45 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.45 1.2-.05 1.7-.8 3.2-.8 1.5 0 1.9.8 3.2.75 1.3 0 2.2-1.2 3-2.4.95-1.4 1.3-2.7 1.35-2.8-.05 0-2.6-1-2.7-4ZM14 5.4c.7-.85 1.15-2 1-3.15-1 .05-2.2.65-2.9 1.5-.65.75-1.2 1.95-1.05 3.1 1.1.1 2.2-.55 2.95-1.45Z" />
    </svg>
  );
}

export default function StoreButtons({ tone = 'onLight', className = '' }) {
  const look = TONES[tone] || TONES.onLight;
  const base = `flex min-w-[10.5rem] flex-1 items-center justify-center gap-3 rounded-xl px-5 py-3 text-left transition sm:flex-none ${look}`;
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <a href={APP_LINKS.android} target="_blank" rel="noopener noreferrer" className={base} aria-label="Get LogBase on Google Play">
        <PlayIcon />
        <span>
          <span className="block text-[11px] leading-none opacity-70">Get it on</span>
          <span className="block text-base font-semibold leading-tight">Google Play</span>
        </span>
      </a>
      {APP_LINKS.ios ? (
        <a href={APP_LINKS.ios} target="_blank" rel="noopener noreferrer" className={base} aria-label="Download LogBase on the App Store">
          <AppleIcon />
          <span>
            <span className="block text-[11px] leading-none opacity-70">Download on the</span>
            <span className="block text-base font-semibold leading-tight">App Store</span>
          </span>
        </a>
      ) : (
        <div className={base} aria-label="Find LogBase on the App Store">
          <AppleIcon />
          <span>
            <span className="block text-[11px] leading-none opacity-70">App Store: search</span>
            <span className="block text-base font-semibold leading-tight">&ldquo;LogBase&rdquo;</span>
          </span>
        </div>
      )}
    </div>
  );
}
