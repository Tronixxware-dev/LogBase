'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { Icon } from '@/components/Icons';
import { BrandMark } from '@/components/Navbar';
import { ThemeIconButton } from '@/components/ThemeToggle';
import CommandPalette from '@/components/CommandPalette';
import InstallButton from '@/components/InstallButton';
import StoreSwitcher from '@/components/StoreSwitcher';
import WatchHowButton from '@/components/WatchHowButton';
import NotificationBell from '@/components/NotificationBell';
import { useShops } from '@/lib/shops';
import { businessTypeOf, hasFeature } from '@/lib/businessTypes';
import { pageTitleFor } from '@/lib/nav';
import { useNativeApp, useStandalone } from '@/lib/nativeApp';
import BusinessMark from '@/components/BusinessMark';
import ColorIcon from '@/components/ColorIcon';
import { settingsOf } from '@/lib/settings';

const openMenu = () => window.dispatchEvent(new Event('logbase:open-menu'));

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

// Inside the store app the top-left button is the business: its logo or avatar. It opens Settings.
function BusinessBadge({ logoUrl, avatar, businessType }) {
  return (
    <Link href="/dashboard/settings?from=logo" aria-label="Settings" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95">
      {logoUrl ? (
        <BusinessMark logoUrl={logoUrl} avatar={avatar} businessType={businessType} className="h-10 w-10 text-base" />
      ) : (
        <span
          className="flex h-10 w-10 items-center justify-center rounded-full"
          style={{
            backgroundImage: 'radial-gradient(circle at 30% 22%, rgb(255 255 255 / 0.7), rgb(255 255 255 / 0) 55%), linear-gradient(135deg, #115e59 0%, #0d9488 52%, #2dd4bf 130%)',
            boxShadow: 'inset 0 -3px 5px rgb(0 0 0 / 0.22), inset 0 2px 3px rgb(255 255 255 / 0.6), 0 3px 6px rgb(0 0 0 / 0.25)',
          }}
        >
          <ColorIcon name="user" className="h-7 w-7" />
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
  // Settings opened with the round badge on the Overview: no page name in the bar (the badge was the label)
  const [fromBadge, setFromBadge] = useState(false);
  useEffect(() => {
    setFromBadge(pathname === '/dashboard/settings' && new URLSearchParams(window.location.search).get('from') === 'logo');
  }, [pathname]);

  return (
    <>
    {/* Pinned to the top of the screen on every size (on large screens it starts after the side menu). The spacer below keeps the page from sliding under it. */}
    <header
      className="lb-flat-header fixed inset-x-0 top-0 z-30 border-b border-gray-200 print:hidden lg:left-64"
      style={{ paddingTop: "var(--safe-top)" }}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        {inApp ? (
          // on the Overview: your business badge (opens Settings); on every other page: the back arrow
          <span className="lg:hidden">
            {atOverview ? (
              <BusinessBadge logoUrl={settingsOf(user).organization.logoUrl} avatar={settingsOf(user).organization.avatar} businessType={businessTypeOf(user)} />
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

        {/* inside the app the page name sits in the bar (the big title on the page is hidden there) */}
        {inApp && <p className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight text-gray-900 lg:hidden">{fromBadge ? '' : title}</p>}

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
            // on a very narrow phone with a store switcher there is no room for the search button too (the page name would be squeezed out)
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 shadow-xs transition active:scale-95 md:hidden ${switcherShown ? 'max-[359px]:hidden' : ''}`}
          >
            <Icon name="search" className="h-5 w-5" />
          </button>
          <InstallButton variant="pill" className="hidden sm:inline-flex" />
          <WatchHowButton />
          <NotificationBell />
          {/* inside the phone app the light / dark switch lives in the menu (More), so the bar keeps room for the page name */}
          <span className={inApp ? 'hidden shrink-0 sm:block' : 'shrink-0'}>
            <ThemeIconButton />
          </span>
        </div>
      </div>
      <CommandPalette />
    </header>
    <div className="print:hidden" style={{ height: "calc(65px + var(--safe-top))" }} aria-hidden="true" />
    </>
  );
}
