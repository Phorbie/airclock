// The build (build.mjs) swaps this for the hashed name of runtime.js.
const PLACEHOLDER = '/__legacy__.js';

/**
 * The first script in each page's head. It marks TVs first: html.tv, for a larger
 * interface and remote-friendly focus, from the browser's name, a screen with no
 * pointer, or ?tv (?tv=0 to turn it off), which this browser remembers.
 *
 * Then up-to-date browsers return at once. Older
 * ones get two classes on <html> for the stylesheet fallbacks (lgc: no :where();
 * nogap: no gap in flex layouts) and the compatibility script, written in so it
 * runs before the app. color-mix() and OffscreenCanvas are the newest things the
 * app relies on (Chrome 111 and Safari 16.4), so a browser with both has the rest.
 */
export const LOADER = `(function(){try{var d=document,r=d.documentElement,w=window;
try{var m=/[?&]tv(?:=([01]))?(?:&|$)/.exec(location.search),s=w.localStorage;if(m)s.setItem('ac:tv',m[1]||'1');var t=s.getItem('ac:tv');
if(t?t==='1':/smart-?tv|tizen|web0s|webos|netcast|bravia|hbbtv|nettv|vidaa|viera|crkey|google ?tv|android ?tv|opera tv|xbox|playstation/i.test(navigator.userAgent)||/AFT[A-Z]/.test(navigator.userAgent)||w.matchMedia&&matchMedia('(pointer: none)').matches)r.classList.add('tv')}catch(e){}
if(w.CSS&&CSS.supports&&CSS.supports('color','color-mix(in srgb,red 50%,blue)')&&w.OffscreenCanvas)return;
try{d.querySelector(':where(html)')}catch(e){r.classList.add('lgc')}
var f=d.createElement('div');f.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute';
f.appendChild(d.createElement('div'));f.appendChild(d.createElement('div'));r.appendChild(f);
if(f.scrollHeight!==1)r.classList.add('nogap');r.removeChild(f);
d.write('<script src="${PLACEHOLDER}"><\\/script>')}catch(e){}})();`;
