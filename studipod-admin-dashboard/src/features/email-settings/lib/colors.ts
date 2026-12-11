const HEX = /^#([0-9a-f]{6})$/i;
const DARK_TEXT = '#0f172a';

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a #rrggbb colour (0 black, 1 white). */
export function luminance(hex: string): number {
  const match = HEX.exec(hex);
  if (!match?.[1]) return 1;
  const n = Number.parseInt(match[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** True when white text reads better than dark text on this colour (as the emails decide). */
export function isDark(hex: string): boolean {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(DARK_TEXT) + 0.05);
}

/** Readable text colour on a background. */
export function textOn(hex: string): string {
  return isDark(hex) ? '#ffffff' : DARK_TEXT;
}

/** A pale tint of a colour (mixed with white). */
export function tint(hex: string, amount: number): string {
  const match = HEX.exec(hex);
  if (!match?.[1]) return '#f8fafc';
  const n = Number.parseInt(match[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((c) => mix(c).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** "#2563EB" → "#2563eb"; anything that isn't a full hex colour comes back as typed. */
export function normaliseHex(value: string): string {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return HEX.test(withHash) ? withHash.toLowerCase() : trimmed;
}
