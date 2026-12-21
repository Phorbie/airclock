// The build (build.mjs) swaps this for the hashed name of runtime.js.
const PLACEHOLDER = '/__legacy__.js';

/**
 * The first script in each page's head. Up-to-date browsers return at once. Older
 * ones get two classes on <html> for the stylesheet fallbacks (lgc: no :where();
 * nogap: no gap in flex layouts) and the compatibility script, written in so it
 * runs before the app. color-mix() and OffscreenCanvas are the newest things the
 * app relies on (Chrome 111 and Safari 16.4), so a browser with both has the rest.
 */
export const LOADER = `(function(){try{var d=document,r=d.documentElement,w=window;
if(w.CSS&&CSS.supports&&CSS.supports('color','color-mix(in srgb,red 50%,blue)')&&w.OffscreenCanvas)return;
try{d.querySelector(':where(html)')}catch(e){r.classList.add('lgc')}
var f=d.createElement('div');f.style.cssText='display:flex;flex-direction:column;row-gap:1px;position:absolute';
f.appendChild(d.createElement('div'));f.appendChild(d.createElement('div'));r.appendChild(f);
if(f.scrollHeight!==1)r.classList.add('nogap');r.removeChild(f);
d.write('<script src="${PLACEHOLDER}"><\\/script>')}catch(e){}})();`;
