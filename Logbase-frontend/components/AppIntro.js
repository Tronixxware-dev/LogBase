// The short moving intro that plays when the LogBase store app opens (iPhone and Android).
// It lines up with the still launch picture (assets/splash.png in Logbase-mobile): the first frame is that picture, then the
// three layers lift apart and settle, rings ripple out, light sweeps across the name, and the screen fades into the app.
//
// How it works: the small script below runs before the page paints. Only when the page is opened inside the store app
// (the wrapper adds "LogBaseApp" to the browser's name) and the app has just been opened (not on every page change) does it
// switch the intro on. In a normal browser nothing shows. It needs no JavaScript to play: it is all CSS, and it removes
// itself after about 2.6 seconds (the script also switches it off after 3.2 seconds, in case an animation never ends).
// Sizes are in vh because the still launch picture is scaled to the height of the screen.

export const introInitScript = `(function(){try{var d=document.documentElement;if(navigator.userAgent.indexOf('LogBaseApp')<0)return;var k='lbIntro';if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');d.setAttribute('data-intro','1');setTimeout(function(){d.removeAttribute('data-intro')},3200)}catch(e){}})();`;

const css = `
.li{display:none}
html[data-intro] .li{
  display:block;position:fixed;inset:0;z-index:2147483000;overflow:hidden;
  background:linear-gradient(160deg,#15564f 0%,#104641 50%,#0b312e 100%);
  animation:li-out .55s cubic-bezier(.4,0,.2,1) 2.05s forwards;
}
.li *{position:absolute;box-sizing:border-box}
.li-b{border-radius:50%;filter:blur(5.5vh);animation:li-breathe 2.4s ease-in-out infinite}
.li-b1{left:calc(50% - 30.97vh);top:16.84vh;width:32.94vh;height:29.28vh;background:rgba(45,212,191,.55)}
.li-b2{left:calc(50% + 4.9vh);top:75.04vh;width:32.94vh;height:29.28vh;background:rgba(45,212,191,.26);animation-delay:.6s}
.li-b3{left:calc(50% + 19.54vh);top:7.32vh;width:21.96vh;height:18.3vh;background:rgba(20,160,140,.14);animation-delay:1.2s}
.li-c{width:15.74vh;height:20.5vh;border-radius:3.51vh;border:.11vh solid rgba(255,255,255,.13);
  background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.015));transform:rotate(-14deg);
  animation:li-drift 2.6s ease-in-out both}
.li-c1{left:calc(50% + 9.3vh);top:6.22vh}
.li-c2{left:calc(50% + 17.35vh);top:4.39vh;animation-delay:.15s}
.li-c3{left:calc(50% - 29.5vh);top:75.04vh;animation-delay:.1s;animation-direction:reverse}
.li-c4{left:calc(50% - 37.92vh);top:78.7vh;animation-delay:.25s;animation-direction:reverse}
.li-tile{left:50%;top:37.7vh;width:13.91vh;height:13.91vh;margin-left:-6.955vh;border-radius:3.37vh;
  background:linear-gradient(160deg,#175e56,#0e403c);border:.07vh solid rgba(255,255,255,.1);
  box-shadow:0 1.46vh 3.29vh rgba(2,20,18,.55),inset 0 .07vh 0 rgba(255,255,255,.12);
  display:flex;align-items:center;justify-content:center;z-index:2;animation:li-tile 1.7s cubic-bezier(.3,.7,.3,1) .1s both}
.li-tile svg{position:static;width:9.88vh;height:9.88vh;overflow:visible}
.li-tile svg path{animation-duration:1.5s;animation-timing-function:cubic-bezier(.3,.8,.3,1);animation-fill-mode:both;animation-delay:.25s}
.li-l1{animation-name:li-up}
.li-l3{animation-name:li-down}
.li-r{left:50%;top:37.7vh;width:13.91vh;height:13.91vh;margin-left:-6.955vh;border-radius:3.37vh;border:.14vh solid rgba(94,234,212,.55);opacity:0;z-index:1}
.li-r1{animation:li-ring 1.5s ease-out .55s both}
.li-r2{animation:li-ring 1.5s ease-out .95s both}
.li-w{left:0;right:0;top:54.17vh;text-align:center;font-family:var(--font-geist-sans),system-ui,sans-serif;font-weight:700;
  font-size:7.32vh;line-height:1;letter-spacing:-.22vh;z-index:2;color:transparent;
  background:linear-gradient(100deg,#fff 0%,#fff 42%,#99f6e4 50%,#fff 58%,#fff 100%);background-size:260% 100%;
  -webkit-background-clip:text;background-clip:text;animation:li-shine 1.2s ease-in-out .75s both}
@keyframes li-up{0%{transform:translateY(0)}28%{transform:translateY(-10px)}62%{transform:translateY(1.2px)}80%{transform:translateY(-.5px)}100%{transform:translateY(0)}}
@keyframes li-down{0%{transform:translateY(0)}28%{transform:translateY(10px)}62%{transform:translateY(-1.2px)}80%{transform:translateY(.5px)}100%{transform:translateY(0)}}
@keyframes li-tile{0%{transform:scale(1)}30%{transform:scale(.95)}65%{transform:scale(1.045)}100%{transform:scale(1)}}
@keyframes li-ring{0%{opacity:.7;transform:scale(1)}100%{opacity:0;transform:scale(2.5)}}
@keyframes li-shine{0%{background-position:100% 0}100%{background-position:0% 0}}
@keyframes li-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
@keyframes li-drift{0%{translate:0 0}100%{translate:1.1vh -1.5vh}}
@keyframes li-out{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.06);visibility:hidden}}
@media (prefers-color-scheme:dark){
  html[data-intro] .li{background:linear-gradient(160deg,#0c3b37 0%,#0a2a28 55%,#071a19 100%)}
  .li-b1{background:rgba(45,212,191,.42)}
  .li-b2{background:rgba(45,212,191,.18)}
}
@media (prefers-reduced-motion:reduce){
  html[data-intro] .li{animation:li-out .3s ease .6s forwards}
  .li *,.li-tile svg path{animation:none!important}
}
`;

export default function AppIntro() {
  return (
    <div className="li" aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="li-b li-b1" />
      <div className="li-b li-b2" />
      <div className="li-b li-b3" />
      <div className="li-c li-c1" />
      <div className="li-c li-c2" />
      <div className="li-c li-c3" />
      <div className="li-c li-c4" />
      <div className="li-r li-r1" />
      <div className="li-r li-r2" />
      <div className="li-tile">
        <svg viewBox="4 6 56 56" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="lig1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5eead4" /><stop offset="1" stopColor="#2dd4bf" /></linearGradient>
            <linearGradient id="lig2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2dd4bf" /><stop offset="1" stopColor="#14b8a6" /></linearGradient>
            <linearGradient id="lig3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14b8a6" /><stop offset="1" stopColor="#0d9488" /></linearGradient>
          </defs>
          <g strokeWidth="2.5" strokeLinejoin="round">
            <path className="li-l3" d="M32 36 51 45 32 54 13 45Z" fill="url(#lig3)" stroke="url(#lig3)" />
            <path className="li-l2" d="M32 26 51 35 32 44 13 35Z" fill="url(#lig2)" stroke="url(#lig2)" />
            <path className="li-l1" d="M32 16 51 25 32 34 13 25Z" fill="url(#lig1)" stroke="url(#lig1)" />
          </g>
        </svg>
      </div>
      <div className="li-w">LogBase</div>
    </div>
  );
}
