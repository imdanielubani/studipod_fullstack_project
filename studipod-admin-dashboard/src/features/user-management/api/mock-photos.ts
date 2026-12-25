// Sample profile photos for the mock APIs: inline pictures, so no network is needed.

/** Every third sample candidate has a profile photo. */
const PHOTO_EVERY = 3;

/** The photo of the sample candidate at this index, or null when they have none. */
export function samplePhoto(index: number): string | null {
  if (index % PHOTO_EVERY !== 0) return null;
  const hue = (index * 47) % 360;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" fill="hsl(${hue} 55% 82%)"/>` +
    `<circle cx="32" cy="25" r="12" fill="hsl(${hue} 35% 45%)"/>` +
    `<path d="M10 64c2-14 11-21 22-21s20 7 22 21z" fill="hsl(${hue} 35% 45%)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
