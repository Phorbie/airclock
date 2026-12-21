/*
 * Air Clock on old screens: iPads on iOS 12 to 16.3 and smart TVs whose browsers
 * run Chromium 69 to 110. The loader in the page's head writes this script in
 * only when the browser lacks color-mix() or OffscreenCanvas, so up-to-date
 * browsers never download it. Plain ES2015, run as is, no build step.
 *
 * Three parts: small polyfills for what the app calls (pointer events from
 * touches among them), a check for variable fonts laid out far too narrow, then a
 * stand-in for CSS color-mix(). The build (build.mjs) finds every color-mix() in the stylesheets,
 * points each such declaration at a custom property inside
 * @supports not (color: color-mix(...)), and lists it in MIX below as
 * [selector, property, value]. Here, for each element the selector matches,
 * the value's var() references are read from that element's computed style,
 * the mix is worked out, and the result is set on the element as that property.
 * Inline styles the app writes with color-mix() are kept aside the same way.
 * Theme changes reach the page as attribute changes, so a MutationObserver
 * runs it again, over just the parts of the page that changed.
 */
(function () {
  'use strict';
  var w = window;
  var d = document;

  // ---------------------------------------------------------------- polyfills
  if (typeof globalThis === 'undefined') w.globalThis = w;
  if (!w.queueMicrotask) {
    w.queueMicrotask = function (f) {
      Promise.resolve().then(f).catch(function (e) {
        setTimeout(function () { throw e; });
      });
    };
  }
  // Designs and scenes are plain JSON.
  if (!w.structuredClone) {
    w.structuredClone = function (v) {
      return v === undefined ? v : JSON.parse(JSON.stringify(v));
    };
  }
  function define(proto, name, fn) {
    if (proto && !proto[name]) Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true });
  }
  function at(n) {
    n = Math.trunc(n) || 0;
    if (n < 0) n += this.length;
    return n < 0 || n >= this.length ? undefined : this[n];
  }
  define(Array.prototype, 'at', at);
  define(String.prototype, 'at', at);
  if (w.Int8Array) define(Object.getPrototypeOf(Int8Array.prototype), 'at', at);
  define(String.prototype, 'replaceAll', function (find, to) {
    if (find instanceof RegExp) return this.replace(find, to);
    return this.replace(new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), to);
  });
  if (!Object.fromEntries) {
    Object.fromEntries = function (list) {
      var o = {};
      Array.from(list, function (e) { o[e[0]] = e[1]; });
      return o;
    };
  }
  // Safari before 14: media query lists only had addListener.
  var mq = w.matchMedia && w.matchMedia('all');
  if (mq && !mq.addEventListener) {
    var MQ = Object.getPrototypeOf(mq);
    MQ.addEventListener = function (t, f) { if (t === 'change') this.addListener(f); };
    MQ.removeEventListener = function (t, f) { if (t === 'change') this.removeListener(f); };
  }
  if (!w.AudioContext && w.webkitAudioContext) w.AudioContext = w.webkitAudioContext;
  // A plain canvas does everything the app asks of an OffscreenCanvas.
  if (!w.OffscreenCanvas) {
    w.OffscreenCanvas = function (width, height) {
      var c = d.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    };
  }
  // Safari before 13.1: sizes are checked on resize and twice a second.
  if (!w.ResizeObserver) {
    w.ResizeObserver = function (cb) {
      var self = this, els = [], seen = [], timer = 0, soon = 0;
      function check() {
        var out = [];
        els.forEach(function (el, i) {
          var cw = el.clientWidth, ch = el.clientHeight;
          if (seen[i] && seen[i][0] === cw && seen[i][1] === ch) return;
          seen[i] = [cw, ch];
          var box = [{ inlineSize: cw, blockSize: ch }];
          out.push({
            target: el,
            contentRect: { x: 0, y: 0, top: 0, left: 0, width: cw, height: ch, right: cw, bottom: ch },
            contentBoxSize: box,
            borderBoxSize: [{ inlineSize: el.offsetWidth, blockSize: el.offsetHeight }],
          });
        });
        if (out.length) cb(out, self);
      }
      this.observe = function (el) {
        if (els.indexOf(el) < 0) els.push(el);
        if (!timer) {
          timer = setInterval(check, 500);
          w.addEventListener('resize', check);
        }
        // One look a frame however many elements start being watched in it.
        soon = soon || requestAnimationFrame(function () { soon = 0; check(); });
      };
      this.unobserve = function (el) {
        var i = els.indexOf(el);
        if (i >= 0) { els.splice(i, 1); seen.splice(i, 1); }
      };
      this.disconnect = function () {
        els = []; seen = [];
        clearInterval(timer); timer = 0;
        w.removeEventListener('resize', check);
      };
    };
  }
  // Safari before 13 has no pointer events: touches and the mouse stand in for them.
  if (!w.PointerEvent) {
    var lastTouch = 0;
    var firePointer = function (type, at, pt, kind, id, buttons) {
      var ev = new MouseEvent(type, {
        bubbles: true, cancelable: true, view: w, button: 0, buttons: buttons,
        clientX: pt.clientX, clientY: pt.clientY, screenX: pt.screenX, screenY: pt.screenY,
      });
      ev.pointerId = id;
      ev.pointerType = kind;
      ev.isPrimary = true;
      (at && at.dispatchEvent ? at : d).dispatchEvent(ev);
    };
    var touches = function (type, buttons) {
      return function (e) {
        lastTouch = Date.now();
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          firePointer(type, t.target, t, 'touch', t.identifier + 2, buttons);
        }
      };
    };
    var opts = { capture: true, passive: true };
    w.addEventListener('touchstart', touches('pointerdown', 1), opts);
    w.addEventListener('touchmove', touches('pointermove', 1), opts);
    w.addEventListener('touchend', touches('pointerup', 0), opts);
    w.addEventListener('touchcancel', touches('pointercancel', 0), opts);
    [['mousedown', 'pointerdown'], ['mousemove', 'pointermove'], ['mouseup', 'pointerup']].forEach(function (m) {
      w.addEventListener(m[0], function (e) {
        // Taps also send mouse events afterwards: those are not new pointers.
        if (Date.now() - lastTouch > 800) firePointer(m[1], e.target, e, 'mouse', 1, e.buttons);
      }, true);
    });
    define(Element.prototype, 'setPointerCapture', function () {});
    define(Element.prototype, 'releasePointerCapture', function () {});
    define(Element.prototype, 'hasPointerCapture', function () { return false; });
  }
  // Safari before 12.1: the gallery's thumbnails check the viewport on scroll and resize.
  if (!w.IntersectionObserver) {
    w.IntersectionObserver = function (callback, options) {
      var self = this, els = [], seen = [], queued = 0;
      var margin = parseFloat((options && options.rootMargin) || '0') || 0;
      var check = function () {
        queued = 0;
        var out = [], vw = w.innerWidth, vh = w.innerHeight;
        for (var i = 0; i < els.length; i++) {
          var r = els[i].getBoundingClientRect();
          var on = r.bottom >= -margin && r.top <= vh + margin && r.right >= -margin && r.left <= vw + margin && (r.width > 0 || r.height > 0);
          if (on !== seen[i]) {
            seen[i] = on;
            out.push({ target: els[i], isIntersecting: on, intersectionRatio: on ? 1 : 0, boundingClientRect: r });
          }
        }
        if (out.length) callback(out, self);
      };
      var soonCheck = function () { if (!queued) queued = setTimeout(check, 100); };
      this.observe = function (el) {
        if (els.indexOf(el) >= 0) return;
        if (!els.length) {
          w.addEventListener('scroll', soonCheck, true);
          w.addEventListener('resize', soonCheck);
        }
        els.push(el);
        seen.push(undefined);
        soonCheck();
      };
      this.unobserve = function (el) {
        var i = els.indexOf(el);
        if (i >= 0) { els.splice(i, 1); seen.splice(i, 1); }
      };
      this.disconnect = function () {
        els = []; seen = [];
        w.removeEventListener('scroll', soonCheck, true);
        w.removeEventListener('resize', soonCheck);
      };
      this.takeRecords = function () { return []; };
    };
  }
  // Safari before 12.1: city search cancels stale lookups; here they just run out.
  if (!w.AbortController) {
    w.AbortController = function () {
      var signal = this.signal = { aborted: false, onabort: null, addEventListener: function () {}, removeEventListener: function () {} };
      this.abort = function () { signal.aborted = true; };
    };
  }
  // Safari before 15: photos are decoded through an image element.
  if (!w.createImageBitmap) {
    w.createImageBitmap = function (blob) {
      return new Promise(function (resolve, reject) {
        var img = new Image(), url = URL.createObjectURL(blob);
        img.onload = function () { URL.revokeObjectURL(url); img.close = function () {}; resolve(img); };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read the image')); };
        img.src = url;
      });
    };
  }
  // Safari before 15.4 has no <dialog>: open and close by attribute.
  if (!('showModal' in d.createElement('dialog'))) {
    var E = HTMLElement.prototype;
    define(E, 'showModal', function () { this.setAttribute('open', ''); });
    define(E, 'show', function () { this.setAttribute('open', ''); });
    if (!('close' in E)) {
      define(E, 'close', function () {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      });
    }
    var st = d.createElement('style');
    st.textContent = 'dialog{display:block;position:fixed;margin:auto;top:0;right:0;bottom:0;left:0;z-index:50}dialog:not([open]){display:none}';
    d.head.appendChild(st);
  }

  // ---------------------------------------------------------------- fonts
  // Chromium 69 on Linux (the base of some smart TVs) lays variable fonts out with
  // a fifth of their width, so text piles up on itself. A family that measures that
  // narrow is mapped to the screen's own fonts instead.
  if (d.fonts && d.fonts.forEach) {
    var badFont = {};
    var SANS = 'local("Roboto"),local("Noto Sans"),local("Droid Sans"),local("Arial"),local("Helvetica"),local("DejaVu Sans"),local("Liberation Sans")';
    var MONO = 'local("Roboto Mono"),local("Droid Sans Mono"),local("DejaVu Sans Mono"),local("Liberation Mono"),local("Courier New")';
    var probe;
    var width = function (family) {
      probe.style.fontFamily = family;
      return probe.getBoundingClientRect().width;
    };
    var checkFonts = function () {
      if (!d.body) return;
      if (!probe) {
        probe = d.createElement('span');
        probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-size:100px';
        probe.textContent = '0000 New York';
      }
      d.body.appendChild(probe);
      var ref = width('sans-serif');
      var css = '';
      d.fonts.forEach(function (f) {
        var family = f.family.replace(/^["']|["']$/g, '');
        if (f.status !== 'loaded' || badFont[family]) return;
        if (width('"' + family + '",sans-serif') > ref * 0.45) return;
        badFont[family] = 1;
        css += '@font-face{font-family:"' + family + '";font-style:normal;font-weight:1 1000;src:' +
          (/mono|code/i.test(family) ? MONO : SANS) + '}';
      });
      d.body.removeChild(probe);
      if (css) {
        var st = d.createElement('style');
        st.textContent = css;
        d.head.appendChild(st);
      }
    };
    d.fonts.ready.then(checkFonts);
    if (d.fonts.addEventListener) d.fonts.addEventListener('loadingdone', function () { setTimeout(checkFonts, 50); });
  }

  // ---------------------------------------------------------------- color-mix
  var MIX = /*MIX*/[];
  var supports = w.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)');
  if (supports) return;

  var cx = d.createElement('canvas').getContext('2d');
  /** Any CSS color the browser knows, as [r, g, b, a] with a in 0–1. */
  function rgba(str) {
    cx.fillStyle = '#010203';
    cx.fillStyle = str;
    var v = cx.fillStyle;
    if (v.charAt(0) === '#') {
      return [parseInt(v.substr(1, 2), 16), parseInt(v.substr(3, 2), 16), parseInt(v.substr(5, 2), 16), 1];
    }
    var m = v.match(/[\d.]+/g) || [0, 0, 0, 0];
    return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1];
  }
  /** Index of the parenthesis closing the one just before `from`. */
  function close(s, from) {
    for (var depth = 1, i = from; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '(') depth++;
      else if (c === ')' && !--depth) return i;
    }
    return -1;
  }
  /** Splits on commas outside parentheses. */
  function args(s) {
    var out = [], depth = 0, start = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && !depth) { out.push(s.slice(start, i).trim()); start = i + 1; }
    }
    out.push(s.slice(start).trim());
    return out;
  }
  /** "red 40%" or "40% red" → [color, fraction or null]. */
  function stop(s) {
    var m = s.match(/^(.*\S)\s+(-?[\d.]+)%$/);
    if (m) return [m[1], m[2] / 100];
    m = s.match(/^(-?[\d.]+)%\s+(.*)$/);
    return m ? [m[2], m[1] / 100] : [s, null];
  }
  /** color-mix(in srgb, A p%, B q%) per CSS Color 5, in premultiplied sRGB. */
  function mix(inner) {
    var a = args(inner);
    if (a.length < 3) return 'transparent';
    var s1 = stop(a[1]), s2 = stop(a[2]);
    var p1 = s1[1], p2 = s2[1];
    if (p1 === null && p2 === null) { p1 = 0.5; p2 = 0.5; }
    else if (p1 === null) p1 = 1 - p2;
    else if (p2 === null) p2 = 1 - p1;
    var sum = p1 + p2;
    if (sum <= 0) return 'transparent';
    var scale = Math.min(sum, 1);
    p1 /= sum; p2 /= sum;
    var c1 = rgba(s1[0]), c2 = rgba(s2[0]);
    var al = c1[3] * p1 + c2[3] * p2;
    if (al <= 0) return 'rgba(0,0,0,0)';
    var ch = function (i) { return Math.round((c1[i] * c1[3] * p1 + c2[i] * c2[3] * p2) / al); };
    return 'rgba(' + ch(0) + ',' + ch(1) + ',' + ch(2) + ',' + +(al * scale).toFixed(4) + ')';
  }
  /** Replaces var() with the element's values, then works out each color-mix(), innermost first. */
  function resolve(value, cs, own) {
    var s = value, i, j, guard = 0;
    while ((i = s.lastIndexOf('var(')) >= 0 && guard++ < 200) {
      j = close(s, i + 4);
      if (j < 0) break;
      var a = s.slice(i + 4, j), k = a.indexOf(',');
      var name = (k < 0 ? a : a.slice(0, k)).trim();
      // A property this element is being given in the same pass wins over the old value.
      var v = own && own[name] != null ? own[name] : cs.getPropertyValue(name).trim();
      if (!v && k >= 0) v = a.slice(k + 1).trim();
      s = s.slice(0, i) + v + s.slice(j + 1);
    }
    while ((i = s.lastIndexOf('color-mix(')) >= 0 && guard++ < 400) {
      j = close(s, i + 10);
      if (j < 0) break;
      s = s.slice(0, i) + mix(s.slice(i + 10, j)) + s.slice(j + 1);
    }
    return s;
  }
  /** For app code that hands a color string to a canvas. */
  w.__acMix = function (value, el) {
    return value.indexOf('var(') < 0 && value.indexOf('color-mix(') < 0 ? value : resolve(value, getComputedStyle(el || d.documentElement));
  };

  function before(a, b) {
    return a === b ? 0 : a.compareDocumentPosition(b) & 4 ? -1 : 1;
  }
  // Inline styles. The app sets them through cssText and setProperty, which drop a
  // color-mix() here, so those two keep such a value in a custom property named
  // --acx-<property>, which takes anything, and run() works it out per element.
  var HOLD = '--acx-';
  var SD = w.CSSStyleDeclaration && CSSStyleDeclaration.prototype;
  var setProp = SD.setProperty, removeProp = SD.removeProperty;
  var cssText = Object.getOwnPropertyDescriptor(SD, 'cssText');
  /** Declarations split on semicolons outside parentheses. */
  function decls(text) {
    var out = [], depth = 0, start = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charAt(i);
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ';' && !depth) { out.push(text.slice(start, i)); start = i + 1; }
    }
    out.push(text.slice(start));
    return out;
  }
  function hold(text) {
    if (String(text).indexOf('color-mix(') < 0) return text;
    return decls(String(text)).map(function (x) {
      var k = x.indexOf(':');
      if (k < 0 || x.indexOf('color-mix(', k) < 0) return x;
      return HOLD + x.slice(0, k).trim() + ':' + x.slice(k + 1);
    }).join(';');
  }
  SD.setProperty = function (prop, value, priority) {
    if (prop.indexOf(HOLD) !== 0) {
      if (value != null && String(value).indexOf('color-mix(') >= 0) return setProp.call(this, HOLD + prop, value);
      if (this.getPropertyValue(HOLD + prop)) removeProp.call(this, HOLD + prop);
    }
    return setProp.call(this, prop, value, priority);
  };
  SD.removeProperty = function (prop) {
    if (prop.indexOf(HOLD) !== 0 && this.getPropertyValue(HOLD + prop)) removeProp.call(this, HOLD + prop);
    return removeProp.call(this, prop);
  };
  if (cssText && cssText.set) {
    Object.defineProperty(SD, 'cssText', {
      configurable: true,
      enumerable: cssText.enumerable,
      get: cssText.get,
      set: function (text) { cssText.set.call(this, hold(text)); },
    });
  }

  /** The elements in `root`, itself included, that `sel` matches. */
  function within(root, sel) {
    var out = [];
    try {
      if (root.matches(sel)) out.push(root);
      var list = root.querySelectorAll(sel);
      for (var i = 0; i < list.length; i++) out.push(list[i]);
    } catch (e) {}
    return out;
  }

  /** Works out the held inline values in `root`: custom properties or the rest. */
  function inlineMixes(root, custom) {
    var held = within(root, '[style*="' + HOLD + '"]');
    for (var h = 0; h < held.length; h++) {
      var el = held[h], st = el.style, cs = null;
      for (var n = 0; n < st.length; n++) {
        if (st[n].indexOf(HOLD) !== 0) continue;
        var prop = st[n].slice(HOLD.length);
        if ((prop.indexOf('--') === 0) !== custom) continue;
        var v = resolve(st.getPropertyValue(st[n]).trim(), cs || (cs = getComputedStyle(el)));
        if (st.getPropertyValue(prop) !== v) setProp.call(st, prop, v);
      }
    }
  }

  /** Every mix in `list` (elements, each with what is under it), worked out again. */
  function pass(list) {
    list.forEach(function (root) {
      // Inline styles as written in the page: hold their mixes like the setters do.
      var found = within(root, '[style*="color-mix"]');
      for (var f = 0; f < found.length; f++) found[f].setAttribute('style', hold(found[f].getAttribute('style')));
      inlineMixes(root, true);
    });
    // Custom properties, one entry an element, in document order.
    var props = [], others = [], at = [];
    list.forEach(function (root) {
      MIX.forEach(function (m) {
        var els = within(root, m[0]);
        for (var i = 0; i < els.length; i++) {
          if (m[3]) { others.push([els[i], m[1], m[2]]); continue; }
          var n = at.indexOf(els[i]);
          if (n < 0) { at.push(els[i]); props.push([els[i], []]); n = props.length - 1; }
          props[n][1].push([m[1], m[2]]);
        }
      });
    });
    props.sort(function (x, y) { return before(x[0], y[0]); });
    // They feed each other down the tree, so an element is read only after what is
    // above it has been written; elements side by side (every widget on a screen)
    // are read together, and the page works its styles out once for them all.
    var batch = [];
    function write() {
      batch.forEach(function (b) {
        for (var k in b[1]) if (b[0].style.getPropertyValue(k) !== b[1][k]) setProp.call(b[0].style, k, b[1][k]);
      });
      batch = [];
    }
    props.forEach(function (p) {
      for (var i = 0; i < batch.length; i++) if (batch[i][0].contains(p[0])) { write(); break; }
      var cs = getComputedStyle(p[0]), own = {};
      p[1].forEach(function (d) { own[d[0]] = resolve(d[1], cs, own); });
      batch.push([p[0], own]);
    });
    write();
    // Then everything that only reads them: all reads, then all writes.
    var writes = others.map(function (p) { return [p[0], p[1], resolve(p[2], getComputedStyle(p[0]))]; });
    writes.forEach(function (p) {
      if (p[0].style.getPropertyValue(p[1]) !== p[2]) setProp.call(p[0].style, p[1], p[2]);
    });
    list.forEach(function (root) { inlineMixes(root, false); });
  }

  // What to look at again: the parts of the page that changed, or all of it. With
  // a screen of previews being built, going over the whole page for each change
  // kept a slow TV busy.
  var observer, queued = 0, roots = [], all = true;
  function run() {
    queued = 0;
    var top = d.documentElement;
    var list = all ? [top] : roots.filter(function (r, i) {
      if (roots.indexOf(r) !== i || !top.contains(r)) return false;
      for (var j = 0; j < roots.length; j++) if (roots[j] !== r && roots[j].contains(r)) return false;
      return true;
    });
    roots = [];
    all = false;
    pass(list);
    // Our own writes are not news.
    if (observer) observer.takeRecords();
  }
  function soon() {
    if (!queued) queued = setTimeout(run, 40);
  }
  function everything() {
    all = true;
    soon();
  }
  w.__acMixRun = everything;

  /** The parts of an inline style that can feed a mix: custom properties and held mixes. */
  function feeding(text) {
    if (!text || (text.indexOf('--') < 0 && text.indexOf('color-mix(') < 0)) return '';
    return decls(text).filter(function (x) {
      return x.trim().indexOf('--') === 0 || x.indexOf('color-mix(') >= 0;
    }).join(';');
  }
  function changed(records) {
    for (var i = 0; i < records.length; i++) {
      var r = records[i], t = r.target;
      if (r.type === 'childList') {
        for (var k = 0; k < r.addedNodes.length; k++) if (r.addedNodes[k].nodeType === 1) roots.push(r.addedNodes[k]);
      } else if (r.attributeName !== 'style' || feeding(r.oldValue) !== feeding(t.getAttribute('style'))) {
        // A class or theme on the page itself reaches everything.
        if (t === d.documentElement || t === d.body) all = true;
        else roots.push(t);
      }
      // A hand turning or a size being fitted changes no mix: nothing to do.
    }
    if (roots.length > 400) all = true;
    if (all || roots.length) soon();
  }

  function start() {
    run();
    observer = new MutationObserver(changed);
    observer.observe(d.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['style', 'class', 'data-theme', 'data-font', 'data-mode'],
    });
    var dark = w.matchMedia && w.matchMedia('(prefers-color-scheme: dark)');
    if (dark) dark.addEventListener('change', everything);
    w.addEventListener('resize', everything);
    // A safety net for changes no attribute shows.
    setInterval(everything, 15000);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start);
  else start();
})();
