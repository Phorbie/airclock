import { describe, expect, it } from 'vitest';
import { asTransform, elementsOf, lowered, plainSize, transform, unwhere } from '../src/legacy/build.mjs';

const run = (css: string) => {
  const mix: unknown[] = [];
  return { css: transform(css, mix, new Map()) as string, mix };
};

describe('legacy stylesheet fallbacks', () => {
  it('unwraps Svelte scoping and refuses :where() lists', () => {
    expect(unwhere('.a:where(.svelte-x) .b:where(.svelte-x)')).toBe('.a.svelte-x .b.svelte-x');
    expect(unwhere(':where(:root, .scope)')).toBeNull();
  });

  it('finds the elements behind a selector', () => {
    expect(elementsOf('.btn:where(.svelte-x):hover::after')).toBe('.btn.svelte-x');
    expect(elementsOf('.list:has(.x) > li')).toBe('.list > li');
  });

  it('picks a plain size out of min(), max() and clamp()', () => {
    expect(plainSize('min(80vw, 40em)')).toBe('80vw');
    expect(plainSize('clamp(12px, 2vw + 4px, 30px)')).toBe('calc(2vw + 4px)');
    expect(plainSize('max(14px, env(safe-area-inset-top))')).toBe('14px');
  });

  it('lowers dvh, then container units, then the functions', () => {
    expect(lowered('calc(clamp(13px, .85cqw + .85cqh + 3px, 46px) * var(--scale,1))')).toEqual([
      ['not (width:1cqw)', 'calc(clamp(13px, .85vw + .85vh + 3px, 46px) * var(--scale,1))'],
      ['not (width:clamp(1px,2px,3px))', 'calc(calc(.85vw + .85vh + 3px) * var(--scale,1))'],
    ]);
    expect(lowered('100dvh')).toEqual([['not (height:1dvh)', '100vh']]);
    expect(lowered('12px')).toEqual([]);
  });

  it('writes translate, rotate and scale as one transform', () => {
    expect(asTransform('-50% -50%')).toBe('translate(-50%,-50%)');
    expect(asTransform(undefined, '-90deg', '2', 'skewX(4deg)')).toBe('rotate(-90deg) scale(2) skewX(4deg)');
    expect(asTransform(undefined, 'x 90deg')).toBeNull();
  });

  it('puts plainer declarations in front of plain values', () => {
    const { css } = run('.a{width:min(80vw,40em);height:100dvh}');
    expect(css).toBe('.a{width:80vw;width:min(80vw,40em);height:100vh;height:100dvh}');
  });

  it('gates custom properties and var() values behind @supports', () => {
    const { css } = run('.s{--edge:clamp(13px, 2cqw, 46px)}');
    expect(css).toContain('@supports not (width:1cqw){.s{--edge:clamp(13px, 2vw, 46px)}');
    expect(css).toContain('@supports not (width:clamp(1px,2px,3px)){.s{--edge:2vw}');
  });

  it('spells out inset', () => {
    const { css } = run('.f{inset:0 var(--r,0px) var(--b,0px) 0}');
    expect(css).toBe('.f{top:0;right:var(--r,0px);bottom:var(--b,0px);left:0;inset:0 var(--r,0px) var(--b,0px) 0}');
  });

  it('copies scoped rules behind .lgc, with their fallbacks', () => {
    const { css } = run('.f:where(.svelte-x){inset:0;translate:-50% -50%}');
    expect(css).toContain('.lgc .f.svelte-x{top:0;right:0;bottom:0;left:0;inset:0;translate:-50% -50%}');
    expect(css).toContain('@supports not (translate:1px){.f:where(.svelte-x){transform: translate(-50%,-50%)}');
    expect(css).toContain('.lgc .f.svelte-x{transform: translate(-50%,-50%)}');
  });

  it('lists color-mix() for the runtime and points declarations at it', () => {
    const { css, mix } = run(':root{--muted:color-mix(in srgb,var(--ink) 52%,var(--paper))}.b{color:color-mix(in srgb,red 50%,blue)}');
    expect(mix).toEqual([
      [':root', '--muted', 'color-mix(in srgb,var(--ink) 52%,var(--paper))', 0],
      ['.b', '--cm0', 'color-mix(in srgb,red 50%,blue)', 1],
    ]);
    expect(css).toContain('@supports not (color:color-mix(in srgb,red 50%,blue)){.b{color: var(--cm0)}');
  });

  it('gives flex gap a margin twin and splits off :focus-visible', () => {
    const { css } = run('.r{display:flex;gap:4px}.a,.b:focus-visible{outline:0}');
    expect(css).toContain('.nogap .r>*+*{margin-left:4px}');
    expect(css).toContain('.a{outline:0}');
    // Old browsers get the ring on :focus instead.
    expect(css).toContain('.lgc .b:focus{outline:0}');
  });
});
