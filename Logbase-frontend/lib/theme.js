// Light / dark theme. The choice is kept on this device. Until someone picks one, the website follows the device setting and the store app is dark.
// The log in and sign up pages always open dark (unless the person switched it on that page): after signing in, the website goes back to the
// person's own choice (or the device setting) and the store app starts in light mode.

export const THEME_KEY = 'logbase_theme';
const AUTH_KEY = 'lb_auth_theme'; // the theme picked on the log in / sign up page, for this visit only

// Runs in the page <head> before anything is drawn, so a dark screen never flashes white first.
export const themeInitScript = `(function(){try{if(navigator.userAgent.indexOf('LogBaseApp')>-1){document.documentElement.classList.add('native-app')}}catch(e){}try{if(sessionStorage.getItem('lb_pull_refresh')){sessionStorage.removeItem('lb_pull_refresh');document.documentElement.classList.add('lb-pull')}}catch(e){}try{var t=localStorage.getItem('${THEME_KEY}');var p=location.pathname;if(p==='/login'||p==='/signup'||p.indexOf('/signup/')===0){var a=null;try{a=sessionStorage.getItem('${AUTH_KEY}')}catch(e){}t=(a==='light'||a==='dark')?a:'dark'}else if(t!=='light'&&t!=='dark'){t=navigator.userAgent.indexOf('LogBaseApp')>-1?'dark':(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}if(t==='dark'){document.documentElement.classList.add('dark')}}catch(e){}})();`;

// After signing in: the store app starts in light mode (the person can still switch to dark; that choice then stays until the next sign-in),
// and the website goes back to the person's own choice or the device setting (the log in page itself was dark).
export function afterSignInTheme() {
  try {
    if (String(navigator.userAgent || '').indexOf('LogBaseApp') > -1) setTheme('light');
    else applyTheme(readStoredTheme() || systemTheme());
  } catch {
    // the theme stays as it was
  }
  try {
    sessionStorage.removeItem(AUTH_KEY);
  } catch {
    // nothing to clear
  }
}

// Signing out takes the person to the log in page, which is dark.
export function authPageTheme() {
  let picked = null;
  try {
    picked = sessionStorage.getItem(AUTH_KEY);
  } catch {
    // dark
  }
  applyTheme(picked === 'light' ? 'light' : 'dark');
}

export function readStoredTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null; // storage blocked: fall back to the device setting
  }
}

export function systemTheme() {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function currentTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

// Saves the choice on this device and applies it straight away.
export function setTheme(theme) {
  applyTheme(theme);
  try {
    sessionStorage.setItem(AUTH_KEY, theme);
  } catch {
    // only the auth pages use this
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // the choice still applies until the page is closed
  }
  window.dispatchEvent(new CustomEvent('logbase:theme-changed', { detail: theme }));
}
