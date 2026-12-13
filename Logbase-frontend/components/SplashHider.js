'use client';

import { useEffect } from 'react';
import { hideSplash } from '@/lib/nativeSplash';
import { isNativeApp } from '@/lib/nativeApp';

// A safety net: whatever page opens (even one that does not call hideSplash itself), the launch picture goes away after 2.5 seconds.
export default function SplashHider() {
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    const t = setTimeout(hideSplash, 2500);
    return () => clearTimeout(t);
  }, []);
  return null;
}
