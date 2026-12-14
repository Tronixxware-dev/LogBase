'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { Icon } from '@/components/Icons';
import { BrandMark } from '@/components/Navbar';
import { ThemeIconButton } from '@/components/ThemeToggle';
import CommandPalette from '@/components/CommandPalette';
import InstallButton from '@/components/InstallButton';
import StoreSwitcher from '@/components/StoreSwitcher';
import NotificationBell from '@/components/NotificationBell';
import { useShops } from '@/lib/shops';
import { businessTypeOf, hasFeature } from '@/lib/businessTypes';
import { pageTitleFor } from '@/lib/nav';
import { settingsOf } from '@/lib/settings';
import { useNativeApp, useStandalone } from '@/lib/nativeApp';

const openMenu = () => window.dispatchEvent(new Event('logbase:open-menu'));

// A friendly round avatar for a business with no logo: its first letter on a colour picked from the name (the same name, the same colour).
const AVATAR_COLOURS = [
  ['#0d9488', '#2dd4bf'],
  ['#7c3aed', '#c084fc'],
  ['#e11d48', '#fb7185'],
  ['#ea580c', '#fbbf24'],
  ['#2563eb', '#60a5fa'],
  ['#16a34a', '#86efac'],
];
function colourFor(name) {
  let h = 0;
  for (const ch of String(name || '?')) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length];
}

// The round back arrow: goes to the page you came from (or to the Overview when there is nothing to go back to).
function BackButton({ className = '' }) {
  const router = useRouter();
  function back() {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/dashboard');
  }
  return (
    <button
      type="button"
      onClick={back}
      aria-label="Go back"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-xs transition active:scale-95 ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>
  );
}

// Inside the store app the top-left button is the business: its logo, or the avatar. It opens Settings.
function BusinessBadge({ logoUrl, name, onProfile }) {
  const [from, to] = colourFor(name);
  return (
    <Link
      href={onProfile ? '/dashboard' : '/dashboard/settings?from=logo'}
      aria-label={onProfile ? 'Back to overview' : 'Settings'}
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-white shadow-xs transition active:scale-95 dark:bg-black"
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-base font-semibold text-white" style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}>
          {String(name || '?').trim().charAt(0).toUpperCase()}
        </span>
      )}
    </Link>
  );
}
const openSearch = () => window.dispatchEvent(new Event('logbase:open-search'));

// The bar across the top of every page: the page name, quick search (Ctrl K) and the light / dark switch.
// On phones it also carries the menu button and the LogBase mark.
export default function TopBar() {
  const pathname = usePathname();
  const { user, can, isOwner } = useUser();
  const { multiple } = useShops();
  const standalone = useStandalone(); // the website on the home screen: no browser back button either
  const atOverview = pathname === '/dashboard' || pathname === '/dashboard/';
  const inApp = useNativeApp(); // the app has the tab bar's More button, so its top-left button is the business badge instead of the menu
  // with a store switcher in the bar, a phone has no room for the word LogBase next to its mark
  const switcherShown = multiple && hasFeature(businessTypeOf(user), 'products');
  const title = pageTitleFor(pathname, { can, isOwner });

  return (
    <>
    {/* Pinned to the top of the screen on every size (on large screens it starts after the side menu). The spacer below keeps the page from sliding under it. */}
    <header
      className="glass fixed inset-x-0 top-0 z-30 border-b border-gray-200 print:hidden lg:left-64"
      style={{ paddingTop: "var(--safe-top)" }}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        {inApp ? (
          // on the Overview: your business badge (opens Profile); on every other page: the back arrow
          <span className="lg:hidden">
            {atOverview ? (
              <BusinessBadge logoUrl={settingsOf(user).organization.logoUrl} name={user.businessName} onProfile={false} />
            ) : (
              <BackButton />
            )}
          </span>
        ) : (
          <>
          {standalone && !atOverview && <BackButton className="lg:hidden" />}
          <button
            type="button"
            onClick={openMenu}
            aria-label="Open menu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 shadow-xs transition active:scale-95 lg:hidden"
          >
            <Icon name="menu" />
          </button>
          </>
        )}

        {/* the store app has the business badge at the left instead: no LogBase mark and name next to it */}
        {!inApp && (
          <Link href="/dashboard" className={`items-center gap-2 lg:hidden ${switcherShown ? 'hidden min-[420px]:flex' : 'flex'}`} aria-label="LogBase home">
            <BrandMark className="h-8 w-8" />
            <span className={`text-lg font-semibold tracking-tight text-gray-900 ${switcherShown ? 'hidden sm:inline' : 'hidden min-[360px]:inline'}`}>LogBase</span>
          </Link>
        )}

        {/* the page name, large screens */}
        <div className="hidden min-w-0 items-center gap-2 text-sm lg:flex">
          <span className="text-gray-400">LogBase</span>
          <Icon name="chevronRight" className="h-3.5 w-3.5 text-gray-300" />
          <span className="truncate font-medium text-gray-900">{title}</span>
        </div>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          <StoreSwitcher />
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search"
            className="hidden h-10 w-64 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-400 shadow-xs transition hover:border-gray-300 hover:text-gray-500 hover:shadow-sm md:flex"
          >
            <Icon name="search" className="h-4 w-4" />
            <span className="flex-1 text-left">Search or jump to…</span>
            <kbd className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-400">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 shadow-xs transition active:scale-95 md:hidden"
          >
            <Icon name="search" className="h-5 w-5" />
          </button>
          <InstallButton variant="pill" className="hidden sm:inline-flex" />
          <NotificationBell />
          <ThemeIconButton />
        </div>
      </div>
      <CommandPalette />
    </header>
    <div className="print:hidden" style={{ height: "calc(65px + var(--safe-top))" }} aria-hidden="true" />
    </>
  );
}
