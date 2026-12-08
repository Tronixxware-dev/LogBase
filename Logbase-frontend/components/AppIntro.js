// The short moving intro that plays when the LogBase store app opens (iPhone and Android).
// It lines up with the still launch picture (assets/splash.png in Logbase-mobile): white, the three layers with LogBase under them.
// The first frame is that picture, then the layers lift away and drop back one by one (the same motion as the loading logo), and the screen fades into the app.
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
  display:block;position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:#fff;
  animation:li-out .5s cubic-bezier(.4,0,.2,1) 2.05s forwards;
}
.li *{position:absolute;box-sizing:border-box}
.li-m{left:calc(50% - 11.7vh);top:33.3vh;width:23.4vh;height:23.4vh;overflow:visible}
.li-m path{animation-duration:1.7s;animation-timing-function:cubic-bezier(.3,.7,.3,1);animation-fill-mode:both}
.li-l1{animation-name:li-s1}
.li-l2{animation-name:li-s2}
.li-l3{animation-name:li-s3}
.li-w{left:0;right:0;top:57.8vh;text-align:center;font-family:var(--font-geist-sans),system-ui,sans-serif;font-weight:700;
  font-size:7.7vh;line-height:1;letter-spacing:-.22vh;color:#134e4a}
@keyframes li-s1{0%,10%{opacity:1;transform:translateY(0)}22%{opacity:0;transform:translateY(4px)}30%{opacity:0;transform:translateY(-16px)}42%{opacity:1;transform:translateY(1.6px)}47%,100%{opacity:1;transform:translateY(0)}}
@keyframes li-s2{0%,10%{opacity:1;transform:translateY(0)}22%{opacity:0;transform:translateY(4px)}38%{opacity:0;transform:translateY(-16px)}50%{opacity:1;transform:translateY(1.6px)}55%,100%{opacity:1;transform:translateY(0)}}
@keyframes li-s3{0%,10%{opacity:1;transform:translateY(0)}22%{opacity:0;transform:translateY(4px)}46%{opacity:0;transform:translateY(-16px)}58%{opacity:1;transform:translateY(1.6px)}63%,100%{opacity:1;transform:translateY(0)}}
@keyframes li-out{0%{opacity:1}100%{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){
  html[data-intro] .li{animation:li-out .3s ease .6s forwards}
  .li-m path{animation:none!important}
}
`;

export default function AppIntro() {
  return (
    <div className="li" aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <svg className="li-m" viewBox="8 9 48 48" xmlns="http://www.w3.org/2000/svg">
        <g transform="translate(32 33) scale(1.15) translate(-32 -33)" strokeWidth="2.5" strokeLinejoin="round">
          <path className="li-l1" d="M32 33 51 42 32 51 13 42Z" fill="#0d9488" stroke="#0d9488" />
          <path className="li-l2" d="M32 24 51 33 32 42 13 33Z" fill="#14b8a6" stroke="#14b8a6" />
          <path className="li-l3" d="M32 15 51 24 32 33 13 24Z" fill="#2dd4bf" stroke="#2dd4bf" />
        </g>
      </svg>
      <div className="li-w">LogBase</div>
    </div>
  );
}
