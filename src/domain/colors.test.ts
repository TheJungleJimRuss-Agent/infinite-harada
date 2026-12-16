import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SWATCHES, isSwatchId } from "./colors";

// Vitest strips CSS imports (including ?raw), so read the stylesheet from disk.
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

/** Variables declared in the :root block (light) or the dark media block. */
function vars(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}
const darkStart = css.indexOf("prefers-color-scheme: dark");
const lightVars = vars(css.slice(0, darkStart));
const darkVars = { ...lightVars, ...vars(css.slice(darkStart, css.indexOf("* { box-sizing")))};

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("swatches", () => {
  it("has about 8 distinct swatches", () => {
    expect(SWATCHES).toHaveLength(8);
    expect(new Set(SWATCHES.map((s) => s.id)).size).toBe(8);
  });
  it("recognises swatch ids", () => {
    expect(isSwatchId("rose")).toBe(true);
    expect(isSwatchId("#ff0000")).toBe(false);
  });
  for (const [theme, v] of [["light", lightVars], ["dark", darkVars]] as const) {
    for (const s of SWATCHES) {
      it(`${s.id} keeps readable text contrast in ${theme}`, () => {
        const fill = v[`--fill-${s.id}`];
        expect(fill, `--fill-${s.id} defined`).toBeTruthy();
        expect(contrast(v["--ink"], fill)).toBeGreaterThanOrEqual(7);
        expect(contrast(v["--ink-soft"], fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v["--danger"], fill)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
