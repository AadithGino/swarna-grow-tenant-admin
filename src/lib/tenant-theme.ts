/**
 * Builds the admin panel theme from a jeweller's two brand colours (custom branding).
 *
 * Every shade the panel uses comes from `primary` (buttons, links, the dark sidebar) and `accent`
 * (highlights, gold text). Text stays readable whatever colours the shop picked: the primary is
 * darkened until white text on it passes 4.5:1, gold text until it passes on white, and the
 * sidebar is always a deep shade of the primary.
 */

type Rgb = [number, number, number];

const HEX = /^#?([0-9a-f]{6})$/i;

export function parseHex(value: string | null | undefined): Rgb | null {
  const m = HEX.exec(String(value ?? "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

function mix(a: Rgb, b: Rgb, amountOfB: number): Rgb {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amountOfB) as Rgb;
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

function luminance([r, g, b]: Rgb) {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Darkens towards black until `ratio` against `against` is met. */
function darkenUntil(color: Rgb, against: Rgb, ratio: number): Rgb {
  let out = color;
  for (let i = 0; i < 40 && contrast(out, against) < ratio; i += 1) out = mix(out, BLACK, 0.06);
  return out;
}

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): Rgb {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255];
}

/** Same hue, set lightness (and cap saturation so deep shades don't look neon). */
function shade(color: Rgb, lightness: number, maxSaturation = 0.78): Rgb {
  const [h, s] = rgbToHsl(color);
  return hslToRgb([h, Math.min(s, maxSaturation), lightness]);
}

function lightAtLeast(color: Rgb, lightness: number): Rgb {
  const [h, s, l] = rgbToHsl(color);
  return hslToRgb([h, s, Math.max(l, lightness)]);
}

export const THEME_VARS = [
  "--wine", "--wine-hover", "--wine-strong", "--wine-deep", "--wine-mid", "--wine-soft", "--wine-tint", "--wine-tint-2",
  "--gold", "--gold-bright", "--gold-deep", "--gold-ink", "--gold-tint", "--gold-soft",
  "--side-1", "--side-2", "--side-3", "--side-gold", "--side-gold-muted", "--side-active", "--side-active-ink",
  "--primary", "--primary-foreground", "--ring", "--chart-1", "--chart-2",
  "--accent", "--accent-foreground",
  "--sidebar", "--sidebar-primary", "--sidebar-primary-foreground", "--sidebar-accent", "--sidebar-border", "--sidebar-ring",
] as const;

export type ThemeVars = Record<(typeof THEME_VARS)[number], string>;

/** All admin brand variables for these two colours. Invalid colours fall back to Swarna Grow's. */
export function buildTenantTheme(primaryHex: string | null | undefined, accentHex: string | null | undefined): ThemeVars {
  const primaryIn = parseHex(primaryHex) ?? ([0x73, 0x03, 0x21] as Rgb);
  const accentIn = parseHex(accentHex) ?? ([0xc9, 0xa2, 0x27] as Rgb);

  const wine = darkenUntil(primaryIn, WHITE, 4.5);
  const side1 = shade(wine, 0.2);
  const side2 = shade(wine, 0.16);
  const side3 = shade(wine, 0.12);
  const sideGold = lightAtLeast(accentIn, 0.8);
  const sideActive = mix(accentIn, WHITE, 0.82);
  const goldText = darkenUntil(accentIn, WHITE, 4.5);

  const t: ThemeVars = {
    "--wine": toHex(wine),
    "--wine-hover": toHex(mix(wine, BLACK, 0.08)),
    "--wine-strong": toHex(mix(wine, BLACK, 0.18)),
    "--wine-deep": toHex(mix(wine, BLACK, 0.25)),
    "--wine-mid": toHex(mix(wine, WHITE, 0.3)),
    "--wine-soft": toHex(mix(wine, WHITE, 0.93)),
    "--wine-tint": toHex(mix(wine, WHITE, 0.95)),
    "--wine-tint-2": toHex(mix(wine, WHITE, 0.91)),
    "--gold": toHex(goldText),
    "--gold-bright": toHex(accentIn),
    "--gold-deep": toHex(darkenUntil(accentIn, WHITE, 5.5)),
    "--gold-ink": toHex(darkenUntil(accentIn, WHITE, 6)),
    "--gold-tint": toHex(mix(accentIn, WHITE, 0.92)),
    "--gold-soft": toHex(mix(accentIn, WHITE, 0.88)),
    "--side-1": toHex(side1),
    "--side-2": toHex(side2),
    "--side-3": toHex(side3),
    "--side-gold": toHex(sideGold),
    "--side-gold-muted": toHex(mix(sideGold, side1, 0.18)),
    "--side-active": toHex(sideActive),
    "--side-active-ink": toHex(darkenUntil(side3, sideActive, 7)),
    "--primary": toHex(wine),
    "--primary-foreground": "#ffffff",
    "--ring": toHex(mix(wine, WHITE, 0.35)),
    "--chart-1": toHex(wine),
    "--chart-2": toHex(mix(wine, WHITE, 0.3)),
    "--accent": toHex(mix(accentIn, WHITE, 0.82)),
    "--accent-foreground": toHex(side3),
    "--sidebar": toHex(side2),
    "--sidebar-primary": toHex(sideActive),
    "--sidebar-primary-foreground": toHex(side3),
    "--sidebar-accent": toHex(mix(side1, WHITE, 0.12)),
    "--sidebar-border": toHex(mix(side1, WHITE, 0.2)),
    "--sidebar-ring": toHex(accentIn),
  };
  return t;
}

/** Applies the theme to the page (inline on <html>), returning a function that removes it. */
export function applyTenantTheme(vars: ThemeVars, root: HTMLElement = document.documentElement): () => void {
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  root.dataset.tenantTheme = "on";
  return () => {
    for (const name of THEME_VARS) root.style.removeProperty(name);
    delete root.dataset.tenantTheme;
  };
}

/** Up to two initials for a shop without a logo ("Ponnu Jewellers" → "PJ"). */
export function brandInitials(name: string | null | undefined) {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
