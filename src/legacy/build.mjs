/**
 * The build's half of running on old screens (see runtime.js for the browser's half).
 * After Astro writes dist/, every stylesheet (the files and the <style> blocks in the
 * pages) gets fallbacks that change nothing in an up-to-date browser:
 *
 * - color-mix(): a regular declaration gets a twin inside
 *   @supports not (color: color-mix(...)) that reads var(--cmN) instead; a custom
 *   property defined with color-mix() is left alone. Both are listed for runtime.js,
 *   which works the colors out per element.
 * - :where(.svelte-xyz), which Svelte writes into scoped selectors: a copy of the rule
 *   without it, behind html.lgc, the class the loader sets where :where() is unknown
 *   (Chrome before 88, Safari before 14). Those browsers drop the original.
 * - dvh, container units, min(), max() and clamp(): plainer declarations in front, for
 *   the browsers that drop the original (dvh before Chrome 108 and Safari 15.4; cqw
 *   before Chrome 105 and Safari 16, read as vw; the functions before Chrome 79, and
 *   clamp before Safari 13.1). A custom property, or a value with var(), is kept
 *   whatever it holds, so its plainer versions go in @supports blocks instead.
 * - inset (Chrome 87, Safari 14.1): top, right, bottom and left in front.
 * - translate, rotate and scale (Chrome 104, Safari 14.1): the same as a transform
 *   inside @supports not (translate: 1px). They no longer animate there.
 * - A selector list with :focus-visible or :has() is dropped whole where those are
 *   unknown, so the other selectors get a rule of their own.
 * - :focus-visible (Chrome 86, Safari 15.4): the same rule on :focus behind html.lgc,
 *   so keys and TV remotes still show where focus is.
 * - Flex gap (Chrome 84, Safari 14.1): margins between the items, behind html.nogap.
 *
 * Changed stylesheets get a new hashed name. runtime.js, with the list filled in, is
 * written as _astro/legacy.<hash>.js and the loader's placeholder points at it.
 */
import { readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { minifySync } from 'vite';
import postcss from 'postcss';

export const PLACEHOLDER = '/__legacy__.js';
const NO_MIX = 'not (color:color-mix(in srgb,red 50%,blue))';

/** Index just past the parenthesis that closes the one opened before `from`. */
function closing(s, from) {
  for (let depth = 1, i = from; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && !--depth) return i + 1;
  }
  return -1;
}

/** Commas outside parentheses. */
function split(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    else if (s[i] === ',' && !depth) { out.push(s.slice(start, i).trim()); start = i + 1; }
  }
  out.push(s.slice(start).trim());
  return out;
}

/** The selector without :where(), or null when a :where() holds a list. */
export function unwhere(sel) {
  let i;
  while ((i = sel.indexOf(':where(')) >= 0) {
    const j = closing(sel, i + 7);
    if (j < 0) return null;
    const inner = sel.slice(i + 7, j - 1);
    if (split(inner).length > 1) return null;
    sel = sel.slice(0, i) + inner + sel.slice(j);
  }
  return sel;
}

/** The legacy copy of a selector, behind html.lgc. */
function behindLgc(sel) {
  if (/^(html|:root)(?![\w-])/.test(sel)) return sel.replace(/^(html|:root)/, 'html.lgc');
  return '.lgc ' + sel;
}

const DYNAMIC = /:(hover|focus-visible|focus-within|focus|active|visited|checked|disabled|enabled|placeholder-shown|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])/g;
/** A selector for the elements whose custom properties feed a rule: no pseudo-elements, states or :has(). */
export function elementsOf(sel) {
  let s = unwhere(sel);
  if (s === null) return null;
  let i;
  while ((i = s.indexOf(':has(')) >= 0) {
    const j = closing(s, i + 5);
    if (j < 0) return null;
    s = s.slice(0, i) + s.slice(j);
  }
  s = s.replace(/::?(before|after|placeholder|selection|marker|first-line|first-letter|backdrop|-webkit-[\w-]+|-moz-[\w-]+)/g, '');
  s = s.replace(DYNAMIC, '').replace(/:not\(\)/g, '').trim();
  if (!s || /[>+~]$/.test(s)) return null;
  return s;
}

/** Whitespace outside parentheses. */
function words(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i <= s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    else if ((i === s.length || /\s/.test(s[i])) && !depth) {
      if (i > start) out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  return out;
}

const CQ = /(\d)(cqw|cqi|cqh|cqb|cqmin|cqmax)\b/g;
const HAS_CQ = /\d(cqw|cqi|cqh|cqb|cqmin|cqmax)\b/;
const V = { cqw: 'vw', cqi: 'vw', cqh: 'vh', cqb: 'vh', cqmin: 'vmin', cqmax: 'vmax' };
const FN = /(^|[^\w-])(min|max|clamp)\(/;

/**
 * Plainer versions of a value, newest browsers first: without dvh, then without
 * container units, then without min(), max() and clamp(). Each pairs the @supports
 * test that picks out the browsers needing it.
 */
export function lowered(value) {
  const out = [];
  let v = value;
  if (/\d[ds]vh\b/.test(v)) out.push(['not (height:1dvh)', (v = v.replace(/(\d)[ds]vh\b/g, '$1vh'))]);
  if (HAS_CQ.test(v)) out.push(['not (width:1cqw)', (v = v.replace(CQ, (_, d, u) => d + V[u]))]);
  if (FN.test(v)) {
    v = plainSize(v);
    if (v) out.push(['not (width:clamp(1px,2px,3px))', v]);
  }
  return out;
}

/** translate, rotate and scale as transform functions, in the order CSS applies them. */
export function asTransform(t, r, sc, transform) {
  const out = [];
  if (t && t !== 'none') {
    const v = words(t);
    out.push(v.length === 3 ? `translate3d(${v.join(',')})` : `translate(${v.join(',')})`);
  }
  if (r && r !== 'none') {
    const v = words(r);
    if (v.length !== 1) return null;
    out.push(`rotate(${v[0]})`);
  }
  if (sc && sc !== 'none') out.push(`scale(${words(sc).slice(0, 2).join(',')})`);
  if (transform && transform !== 'none') out.push(transform);
  return out.join(' ');
}

/** First argument of min()/max(), the middle of clamp() unless it uses container units. */
export function plainSize(value) {
  let s = value, guard = 0, m;
  while ((m = /(?:^|[^\w-])(min|max|clamp)\(/.exec(s)) && guard++ < 50) {
    const start = m.index + m[0].length - m[1].length - 1;
    const j = closing(s, start + m[1].length + 1);
    if (j < 0) return null;
    const a = split(s.slice(start + m[1].length + 1, j - 1));
    let pick = a[0];
    if (m[1] === 'clamp' && a.length === 3) pick = /cq[whib]|cqmin|cqmax/.test(a[1]) ? a[0] : a[1];
    if (/[+*/]|\s-\s/.test(pick) && !/^calc\(/.test(pick)) pick = `calc(${pick})`;
    s = s.slice(0, start) + pick + s.slice(j);
  }
  return /cq[whib]|cqmin|cqmax|env\(/.test(s) ? null : s;
}

/**
 * Adds the fallbacks to one stylesheet. `mix` collects runtime.js's list:
 * [selector, property, value, 1 when the property is one of ours].
 */
export function transform(css, mix, names) {
  const root = postcss.parse(css);
  const nameFor = (value) => {
    if (!names.has(value)) names.set(value, `--cm${names.size}`);
    return names.get(value);
  };
  const rules = [];
  root.walkRules((rule) => rules.push(rule));
  for (const rule of rules) {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) continue;
    if (rule.selector.includes('.lgc ') || rule.selector.includes('html.lgc')) continue;
    const sels = rule.selectors;
    const risky = (s) => /:focus-visible|:has\(/.test(s);
    const lgcSels = sels.filter((s) => s.includes(':where(')).map(unwhere).filter((s) => s && !risky(s)).map(behindLgc);
    const after = [];
    const blocks = [];
    const block = (test, nodes) => {
      const at = postcss.atRule({ name: 'supports', params: test });
      at.append(rule.clone({ nodes: nodes.map((n) => n.clone()) }));
      if (lgcSels.length) at.append(rule.clone({ selectors: lgcSels, nodes: nodes.map((n) => n.clone()) }));
      blocks.push(at);
    };

    // Declarations first, so the copies below carry their fallbacks.
    const fallbacks = [];
    const gated = [];
    rule.walkDecls((d) => {
      const custom = d.prop.startsWith('--');
      if (d.value.includes('color-mix(')) {
        const targets = sels.map(elementsOf).filter(Boolean);
        if (custom) {
          for (const t of targets) mix.push([t, d.prop, d.value, 0]);
        } else {
          const name = nameFor(d.value);
          for (const t of targets) mix.push([t, name, d.value, 1]);
          fallbacks.push(postcss.decl({ prop: d.prop, value: `var(${name})`, important: d.important }));
        }
        return;
      }
      if (d.prop === 'inset') {
        const [t, r = t, b = t, l = r] = words(d.value);
        for (const [prop, value] of [['top', t], ['right', r], ['bottom', b], ['left', l]]) d.cloneBefore({ prop, value });
      }
      const plainer = lowered(d.value);
      if (!plainer.length) return;
      if (custom || d.value.includes('var(')) {
        for (const [test, value] of plainer) gated.push([test, d.clone({ value })]);
      } else {
        for (const [, value] of plainer.reverse()) d.cloneBefore({ value });
      }
    });
    if (fallbacks.length) block(NO_MIX, fallbacks);
    const last = (p) => rule.nodes.filter((n) => n.type === 'decl' && n.prop === p).at(-1);
    const [t, r, sc] = ['translate', 'rotate', 'scale'].map((p) => last(p));
    if (t || r || sc) {
      const value = asTransform(t?.value, r?.value, sc?.value, last('transform')?.value);
      if (value) block('not (translate:1px)', [postcss.decl({ prop: 'transform', value })]);
    }
    for (const test of [...new Set(gated.map(([t]) => t))]) block(test, gated.filter(([t]) => t === test).map(([, d]) => d));

    // Selector lists that old browsers drop whole.
    if (sels.length > 1 && sels.some(risky) && sels.some((s) => !risky(s))) {
      after.push(rule.clone({ selectors: sels.filter((s) => !risky(s)) }));
    }

    // :where() from Svelte's scoping.
    if (lgcSels.length) after.push(rule.clone({ selectors: lgcSels }));

    // Focus rings where :focus-visible is unknown.
    const focusSels = sels
      .filter((s) => s.includes(':focus-visible') && !s.includes(':has('))
      .map(unwhere)
      .filter((s) => s && !s.includes('.lgc'))
      .map((s) => behindLgc(s.replace(/:focus-visible/g, ':focus')));
    if (focusSels.length) after.push(rule.clone({ selectors: focusSels }));

    // Flex gap.
    const decl = (p) => rule.nodes.filter((n) => n.type === 'decl' && n.prop === p).at(-1);
    const display = decl('display')?.value;
    const gap = decl('gap')?.value ?? decl('column-gap')?.value ?? decl('row-gap')?.value;
    if ((display === 'flex' || display === 'inline-flex') && gap && !/var\(/.test(gap)) {
      const column = /^column/.test(decl('flex-direction')?.value ?? '');
      const g = gap.split(/\s+/);
      const size = column ? g[0] : (g[1] ?? g[0]);
      const items = sels.map(unwhere).filter((s) => s !== null && !risky(s)).map((s) => `.nogap ${s.replace(/::?(before|after)$/, '')}>*+*`);
      if (items.length && size !== '0' && size !== 'normal') {
        after.push(postcss.rule({ selectors: items, nodes: [postcss.decl({ prop: column ? 'margin-top' : 'margin-left', value: size })] }));
      }
    }

    // Copies, then the @supports blocks, which must win over them.
    for (const node of [...after, ...blocks].reverse()) rule.after(node);
  }
  return root.toString();
}

const hash = (s) => createHash('sha256').update(s).digest('base64url').replace(/[-_]/g, '').slice(0, 8);

async function files(dir, ext, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await files(p, ext, out);
    else if (ext.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

export default function legacy() {
  return {
    name: 'air-clock-legacy',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir).replace(/\/$/, '');
        const mix = [];
        const names = new Map();
        const renamed = new Map();

        for (const path of await files(`${root}/_astro`, ['.css'])) {
          const css = await readFile(path, 'utf8');
          const out = transform(css, mix, names);
          if (out === css) continue;
          const base = path.slice(path.lastIndexOf('/') + 1);
          const next = base.replace(/\.[\w-]{8}\.css$/, `.${hash(out)}.css`);
          await writeFile(path.slice(0, -base.length) + next, out);
          if (next !== base) {
            await rm(path);
            renamed.set(base, next);
          }
        }
        const pages = await files(root, ['.html']);
        for (const path of pages) {
          const html = await readFile(path, 'utf8');
          const out = html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, b) => a + transform(css, mix, names) + b);
          if (out !== html) await writeFile(path, out);
        }

        // One entry per selector, property and value.
        const seen = new Set();
        const list = mix.filter((m) => {
          const k = m.join('\u0000');
          return !seen.has(k) && seen.add(k);
        });
        const runtime = await readFile(new URL('./runtime.js', import.meta.url), 'utf8');
        // Minified here, since nothing else bundles it. Already plain ES2015, so
        // the minifier only shortens it and keeps it to ES2015.
        const out = minifySync('legacy.js', runtime.replace('/*MIX*/[]', JSON.stringify(list)), {
          compress: { target: 'es2015' },
        });
        if (out.errors.length) throw new Error(`legacy: ${out.errors[0].message}`);
        const js = out.code;
        const legacyName = `legacy.${hash(js)}.js`;
        await writeFile(`${root}/_astro/${legacyName}`, js);

        for (const path of await files(root, ['.html', '.js', '.css'])) {
          let s = await readFile(path, 'utf8');
          const before = s;
          for (const [a, b] of renamed) s = s.split(a).join(b);
          s = s.split(PLACEHOLDER).join(`/_astro/${legacyName}`);
          if (s !== before) await writeFile(path, s);
        }
        logger.info(`legacy: ${list.length} color mixes, ${renamed.size} stylesheets, ${legacyName}`);
      },
    },
  };
}
