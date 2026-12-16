/** Fill-color swatches. A goal stores the swatch `id`; CSS defines `--fill-<id>` for light and dark. */
export const SWATCHES = [
  { id: "rose", label: "Rose" },
  { id: "peach", label: "Peach" },
  { id: "sand", label: "Sand" },
  { id: "lime", label: "Lime" },
  { id: "mint", label: "Mint" },
  { id: "sky", label: "Sky" },
  { id: "lavender", label: "Lavender" },
  { id: "pink", label: "Pink" },
] as const;

export type SwatchId = (typeof SWATCHES)[number]["id"];

export function isSwatchId(v: unknown): v is SwatchId {
  return SWATCHES.some((s) => s.id === v);
}
