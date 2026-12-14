'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import ColorIcon from '@/components/ColorIcon';
import { businessTypeOf } from '@/lib/businessTypes';
import { isActive, labelFor, onlineShopLink, visibleLinks } from '@/lib/nav';
import { useNativeApp } from '@/lib/nativeApp';

const openMenu = () => window.dispatchEvent(new Event('logbase:open-menu'));
const MAX_TABS = 4;

// The tab bar along the bottom of the screen inside the Android / iPhone app (the website keeps its top bar and menu).
// The tabs are the first pages of the same menu the person already has (so each business type and each staff member gets
// their own), and "More" opens the full menu.
export default function BottomTabs() {
  const inApp = useNativeApp();
  const pathname = usePathname();
  const { user, can, isOwner } = useUser();
  const [typing, setTyping] = useState(false);

  // while a field is being typed in, the keyboard takes the bottom of the screen: the bar steps aside
  useEffect(() => {
    if (!inApp) return undefined;
    const isField = (el) => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(el.type);
    const onIn = (e) => isField(e.target) && setTyping(true);
    const onOut = () => setTyping(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, [inApp]);

  if (!inApp || !user || typing) return null;

  const businessType = businessTypeOf(user);
  const { top } = visibleLinks({ can, isOwner, businessType });
  const showsRecordItem = top.some((l) => l.label === 'Record sale');
  // the owner's Repairs tab is the Online shop instead (staff keep Repairs: the shop settings are the owner's)
  const tabs = top
    .filter((l) => !l.searchOnly)
    .slice(0, MAX_TABS)
    .map((l) => (isOwner && l.href === '/dashboard/repairs' ? { ...onlineShopLink, label: 'Online shop' } : l));
  const activeTab = tabs.find((l) => isActive(pathname, l, showsRecordItem) || (l.children || []).some((c) => isActive(pathname, c, showsRecordItem)));

  return (
    <nav
      aria-label="Main"
      className="lb-float-tabs fixed inset-x-3 z-30 print:hidden lg:hidden"
      style={{ bottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
    >
      <ul className="mx-auto flex h-[4.5rem] max-w-xl items-stretch justify-around px-1">
        {tabs.map((link) => {
          const active = activeTab === link;
          return (
            <li key={`${link.href}-${link.label}`} className="min-w-0 flex-1">
              <Link
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`lb-tab relative flex h-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition active:scale-95 ${active ? 'lb-tab-on text-gray-900 font-semibold' : 'text-gray-500'}`}
              >
                <span className="relative flex h-9 w-9 items-center justify-center">
                  {active && <span className="absolute inset-0 rounded-full bg-[#00c950]/15" aria-hidden="true" />}
                  <ColorIcon name={link.icon} className="lb-tab-icon relative h-7 w-7" />
                </span>
                <span className="max-w-full truncate">{labelFor(link, can, businessType)}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button type="button" onClick={openMenu} className="lb-tab flex h-full w-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-gray-500 transition active:scale-95">
            <span className="flex h-9 w-9 items-center justify-center">
              <ColorIcon name="menu" className="lb-tab-icon h-7 w-7" />
            </span>
            <span>More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
