/** Reads the numbers scripts/space-data.mjs packs: zigzag varints, five bits a base-64 character, '.' between runs. */
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = new Map([...ALPHA].map((c, i) => [c, i]));

export function unpack(text: string): number[][] {
  return text.split('.').map((run) => {
    const out: number[] = [];
    let u = 0, scale = 1;
    for (const c of run) {
      const v = VALUE.get(c)!;
      u += (v & 31) * scale;
      if (v & 32) scale *= 32;
      else {
        out.push(u % 2 ? -(u + 1) / 2 : u / 2);
        u = 0;
        scale = 1;
      }
    }
    return out;
  });
}
