'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/components/UserProvider';
import { Icon } from '@/components/Icons';
import { businessTypeOf } from '@/lib/businessTypes';
import { isActive, labelFor, visibleLinks } from '@/lib/nav';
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
  const tabs = top.filter((l) => !l.searchOnly).slice(0, MAX_TABS);
  const activeTab = tabs.find((l) => isActive(pathname, l, showsRecordItem) || (l.children || []).some((c) => isActive(pathname, c, showsRecordItem)));

  return (
    <nav
      aria-label="Main"
      className="glass fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 print:hidden lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex h-16 max-w-xl items-stretch justify-around px-1">
        {tabs.map((link) => {
          const active = activeTab === link;
          return (
            <li key={`${link.href}-${link.label}`} className="min-w-0 flex-1">
              <Link
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition active:scale-95 ${active ? 'text-primary' : 'text-gray-500'}`}
              >
                <Icon name={link.icon} className={`h-6 w-6 ${active ? 'text-primary' : 'text-gray-400'}`} />
                <span className="max-w-full truncate">{labelFor(link, can, businessType)}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button type="button" onClick={openMenu} className="flex h-full w-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-gray-500 transition active:scale-95">
            <Icon name="menu" className="h-6 w-6 text-gray-400" />
            <span>More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
