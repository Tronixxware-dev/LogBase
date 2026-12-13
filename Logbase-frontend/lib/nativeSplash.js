// The store app shows its launch picture (the layers and "LogBase") until the website is ready, then fades it away.
// The app hides it by itself after a few seconds (capacitor.config.json); these helpers hide it sooner, as soon as the first
// real screen is ready, so the person sees ONE opening picture and then the app, never a second loading screen in between.
// Does nothing in a browser or in a store build that has no launch-picture plugin.

let hidden = false;

export function hideSplash() {
  if (hidden || typeof window === 'undefined') return;
  const cap = window.Capacitor;
  if (!cap) return;
  try {
    const plugin = cap.Plugins && cap.Plugins.SplashScreen;
    if (plugin && typeof plugin.hide === 'function') {
      hidden = true;
      plugin.hide({ fadeOutDuration: 250 });
    }
  } catch {
    // the app hides it by itself after a few seconds
  }
}
