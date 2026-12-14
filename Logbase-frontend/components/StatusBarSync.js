'use client';

import { useEffect } from 'react';
import { isNativeApp } from '@/lib/nativeApp';

// The strip behind the clock and the dynamic island is drawn by the phone, not by the page.
// In the store app it follows the light / dark look: white with dark writing in light mode, black with white writing in dark mode.
// It watches the page's "dark" class, so the theme button, signing in and signing out all update it.
export default function StatusBarSync() {
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    const cap = window.Capacitor;
    let bar = null;
    try {
      if (cap && (typeof cap.isPluginAvailable !== 'function' || cap.isPluginAvailable('StatusBar'))) bar = cap.Plugins && cap.Plugins.StatusBar;
    } catch {
      bar = null;
    }
    if (!bar) return undefined;

    let last = '';
    function apply() {
      const dark = document.documentElement.classList.contains('dark');
      const key = dark ? 'dark' : 'light';
      if (key === last) return;
      last = key;
      try {
        // "DARK" means white writing (for a dark strip), "LIGHT" means dark writing (for a light strip)
        Promise.resolve(bar.setStyle({ style: dark ? 'DARK' : 'LIGHT' })).catch(() => {});
        Promise.resolve(bar.setBackgroundColor({ color: dark ? '#000000' : '#ffffff' })).catch(() => {});
      } catch {
        // an older app without this plugin: the strip simply stays as it is
      }
    }

    apply();
    const watcher = new MutationObserver(apply);
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => watcher.disconnect();
  }, []);
  return null;
}
