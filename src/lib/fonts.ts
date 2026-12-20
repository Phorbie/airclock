/** Fonts beyond the self-hosted set come from Google Fonts, loaded the first time a design names one. */
import { isFontId } from './schema';

const asked = new Set<string>();

export function loadGoogleFont(name: string) {
  if (asked.has(name) || typeof document === 'undefined') return;
  asked.add(name);
  const family = encodeURIComponent(name).replace(/%20/g, '+');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  // Ask for every weight; families without a weight axis refuse that, so fall back to the plain family.
  link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@100..900&display=swap`;
  link.onerror = () => {
    link.onerror = null;
    link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  };
  document.head.append(link);
}

/** How an element wears a font value: a data-font attribute for our own, a --font stack for Google's. */
export function fontAttrs(font: string): { attr: string | null; stack: string | null } {
  if (!font) return { attr: null, stack: null };
  if (isFontId(font)) return { attr: font, stack: null };
  loadGoogleFont(font);
  return { attr: null, stack: `'${font}', system-ui, sans-serif` };
}

export const WEIGHTS: Record<string, number> = { thin: 100, light: 200, regular: 400, medium: 500, bold: 700, black: 900 };
