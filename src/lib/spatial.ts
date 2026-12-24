/**
 * Arrow keys for TV remotes, and keyboards: Up, Down, Left and Right move focus to
 * the nearest control that way, inside the panel or dialog that holds focus, and
 * OK (Enter) presses it. A control that uses arrows keeps the ones it needs: text
 * and sliders keep Left and Right, a list of choices handles its own and lets the
 * rest through, and Left and Right step a drop-down. Focus on the page itself is
 * left to the screen: the clock calls up its buttons, the editor moves a widget.
 * A TV's Back key works as Esc, and so does an app's Back (see back()).
 *
 * The launcher, the editor and the gallery install it when they load.
 */

export type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const CONTROLS =
  'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Focus moves only within one of these while it is inside it. */
const SCOPES = '[data-nav-scope], [role="dialog"], dialog[open]';
const TYPED = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=color]):not([type=file])';
// webOS and Tizen give their Back key a key code and no name.
const BACK = new Set(['GoBack', 'BrowserBack']);
const BACK_CODES = new Set([461, 10009]);

/** True when the focused control uses this arrow itself. */
export function keeps(el: Element, dir: Dir): boolean {
  const across = dir === 'left' || dir === 'right';
  if (el.matches('[contenteditable]:not([contenteditable="false"])')) return true;
  if (el instanceof HTMLTextAreaElement) {
    // Up leaves from the start of the text, Down from its end.
    return across || (dir === 'up' ? el.selectionStart > 0 : el.selectionEnd < el.value.length);
  }
  return across && el.matches(`${TYPED}, [role="slider"]`);
}

/** Where a control is on screen, or null when it cannot be seen. */
function placed(el: Element): DOMRect | null {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  if (el.closest('[inert], [aria-hidden="true"]') || getComputedStyle(el).visibility === 'hidden') return null;
  return r;
}

const apart = (a1: number, a2: number, b1: number, b2: number) => Math.max(0, b1 - a2, a1 - b2);
const outside = (a: DOMRect, b: DOMRect) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;

/**
 * True when `el` is scrolled out of sight in a scrolling box that focus is not in,
 * like a card off the end of a row seen from the toolbar. Inside the same box it
 * counts, so the arrows can scroll along it.
 */
function clipped(el: Element, r: DOMRect, at: Element, boxes: Map<Element, DOMRect | null>): boolean {
  for (let p = el.parentElement; p && !p.contains(at); p = p.parentElement) {
    let box = boxes.get(p);
    if (box === undefined) {
      const o = getComputedStyle(p);
      box = /auto|scroll|hidden|clip/.test(o.overflowX + o.overflowY) ? p.getBoundingClientRect() : null;
      boxes.set(p, box);
    }
    if (box && outside(r, box)) return true;
  }
  return false;
}

/**
 * How far `to` is from `from` going `dir`: the gap along the way plus twice the
 * offset across it, so a control straight ahead beats a nearer one off to the side.
 * Infinity when `to` is not that way at all.
 */
export function score(from: DOMRect, to: DOMRect, dir: Dir): number {
  const v = dir === 'up' || dir === 'down';
  const fwd = dir === 'down' || dir === 'right';
  const along = v ? (fwd ? to.top - from.bottom : from.top - to.bottom) : fwd ? to.left - from.right : from.left - to.right;
  const centre = v ? to.top + to.bottom - from.top - from.bottom : to.left + to.right - from.left - from.right;
  if (along < -6 || (fwd ? centre : -centre) <= 0) return Infinity;
  const across = v ? apart(from.left, from.right, to.left, to.right) : apart(from.top, from.bottom, to.top, to.bottom);
  // Among controls level with this one, the one most nearly in line.
  const offset = v ? Math.abs(to.left + to.right - from.left - from.right) : Math.abs(to.top + to.bottom - from.top - from.bottom);
  return Math.max(0, along) + 2 * across + offset / 100;
}

/** The controls focus can move between from `el`: its scope's, or the page's outside any scope. */
function around(el: Element): Element[] {
  const scope = el.closest(SCOPES);
  const all = [...(scope ?? document).querySelectorAll(CONTROLS)];
  return scope ? all : all.filter((c) => !c.closest(SCOPES));
}

/** The boxes around `el` that scroll, innermost first, inside its scope. */
function scrollers(el: Element): Element[] {
  const out: Element[] = [];
  for (let p = el.parentElement; p && !p.matches(SCOPES); p = p.parentElement) {
    const o = getComputedStyle(p);
    if (/auto|scroll/.test(o.overflowX + o.overflowY)) out.push(p);
  }
  return out;
}

/**
 * The control to move to from `el` going `dir`, if there is one: first inside the
 * box that scrolls `el`, then the box around that, and so on, so the arrows read
 * on through what is scrolled away (along a row of cards, back up a long panel)
 * before leaving it; then anywhere in the scope.
 */
export function next(el: Element, dir: Dir): HTMLElement | null {
  const from = el.getBoundingClientRect();
  const boxes = new Map<Element, DOMRect | null>();
  const pick = (list: Element[]) => {
    let best: Element | null = null;
    let low = Infinity;
    for (const c of list) {
      if (c === el || el.contains(c)) continue;
      const r = placed(c);
      const s = r ? score(from, r, dir) : Infinity;
      if (s < low && !clipped(c, r!, el, boxes)) [best, low] = [c, s];
    }
    return best as HTMLElement | null;
  };
  const all = around(el);
  for (const box of scrollers(el)) {
    const found = pick(all.filter((c) => box.contains(c)));
    if (found) return found;
  }
  return pick(all);
}

/** The first control that can be seen inside `root`. */
export function first(root: Element): HTMLElement | null {
  for (const c of root.querySelectorAll(CONTROLS)) if (placed(c)) return c as HTMLElement;
  return null;
}

/** Focus a control and bring it into view without a jump. */
export function go(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Whether `el` can be seen: buttons that faded away keep focus but don't count. */
function seen(el: Element): boolean {
  if (!placed(el)) return false;
  for (let at: Element | null = el; at; at = at.parentElement) if (Number(getComputedStyle(at).opacity) < 0.05) return false;
  return true;
}

/**
 * Back, from a TV remote or an app: closes the open dialog, or sends Esc to what
 * is showing (a sheet, the start screen, the clock's buttons). False when
 * nothing was open, so an app can go back a page or leave.
 */
export function back(): boolean {
  const at = document.activeElement as HTMLElement | null;
  const dialog = (at?.closest('dialog[open]') ?? document.querySelector('dialog[open]')) as HTMLDialogElement | null;
  if (dialog) {
    dialog.close();
    return true;
  }
  const modal = document.querySelector<HTMLElement>('[aria-modal="true"]');
  const to = modal ? (at && modal.contains(at) ? at : modal) : at && at !== document.body && seen(at) ? at : null;
  if (!to) return false;
  to.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return true;
}

/** Lets the app around the page ask it to go back (lib/app.ts). */
export function exposeBack(): void {
  if (document.documentElement.classList.contains('app')) (window as { AirClock?: { back(): boolean } }).AirClock = { back };
}

function onKey(e: KeyboardEvent) {
  const at = document.activeElement as HTMLElement | null;
  if (BACK.has(e.key) || BACK_CODES.has(e.keyCode)) {
    e.preventDefault();
    back();
    return;
  }
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !at || at === document.body) return;
  if (at instanceof HTMLSelectElement && e.key === 'Enter' && 'showPicker' in at) {
    try {
      at.showPicker();
      e.preventDefault();
    } catch {}
    return;
  }
  const dir = DIRS[e.key];
  if (!dir || e.shiftKey) return;
  // A panel or dialog that holds focus itself: start at its first control.
  if (at.matches(SCOPES)) {
    const f = first(at);
    if (f) {
      e.preventDefault();
      go(f);
    }
    return;
  }
  if (!at.matches(CONTROLS) || keeps(at, dir)) return;
  if (at instanceof HTMLSelectElement && (dir === 'left' || dir === 'right')) {
    e.preventDefault();
    const i = at.selectedIndex + (dir === 'right' ? 1 : -1);
    if (i < 0 || i >= at.options.length) return;
    at.selectedIndex = i;
    at.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const to = next(at, dir);
  if (!to) return;
  e.preventDefault();
  go(to);
}

let installed = false;
/** Start arrow-key focus for the page; once is enough. */
export function installArrows(): void {
  if (installed) return;
  installed = true;
  addEventListener('keydown', onKey);
  exposeBack();
}
