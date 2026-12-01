// Human-readable device descriptions and masked identifiers for security screens.

export type DeviceKind = 'DESKTOP' | 'MOBILE' | 'TABLET';

export interface ClientDevice {
  /** For example "Chrome on Windows". */
  readonly label: string;
  readonly kind: DeviceKind;
}

export const UNKNOWN_DEVICE_LABEL = 'Unknown device';

const MASK = '•••';
const PHONE_VISIBLE_PREFIX_DIGITS = 3;
const PHONE_VISIBLE_SUFFIX_DIGITS = 4;

// Order matters: Chromium-based browsers also say "Chrome" and "Safari".
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\bOPR\/|\bOpera\b/, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bChrome\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
];

// Windows 10 and 11 send the same token, so the version is not shown.
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

function firstMatch(userAgent: string, table: readonly (readonly [RegExp, string])[]) {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

function kindOf(userAgent: string): DeviceKind {
  if (/\biPad\b|\bTablet\b|\bPlayBook\b|\bSilk\//.test(userAgent)) return 'TABLET';
  if (/\bAndroid\b/.test(userAgent) && !/\bMobile\b/.test(userAgent)) return 'TABLET';
  if (/\bMobi|\biPhone\b|\biPod\b|\bAndroid\b/.test(userAgent)) return 'MOBILE';
  return 'DESKTOP';
}

/** Describes the browser and system from a User-Agent header. */
export function describeDevice(userAgent: string | null): ClientDevice {
  if (!userAgent) return { label: UNKNOWN_DEVICE_LABEL, kind: 'DESKTOP' };
  const browser = firstMatch(userAgent, BROWSERS);
  const system = firstMatch(userAgent, SYSTEMS);
  const label =
    browser && system ? `${browser} on ${system}` : (browser ?? system ?? UNKNOWN_DEVICE_LABEL);
  return { label, kind: kindOf(userAgent) };
}

/** "102.89.14.7" becomes "102.89.•••.7"; IPv6 keeps its first two groups. */
export function maskIpAddress(ipAddress: string | null): string | null {
  if (!ipAddress) return null;
  const ipv4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.\d{1,3}\.(\d{1,3})$/i.exec(ipAddress);
  if (ipv4) return `${ipv4[1]}.${ipv4[2]}.${MASK}.${ipv4[3]}`;
  if (ipAddress.includes(':')) {
    const [first = '', second = ''] = ipAddress.split(':');
    return `${first}:${second}:${MASK}`;
  }
  return MASK;
}

/** "+234 803 123 4214" becomes "+234 ••• 4214". Never reveals the middle digits. */
export function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  const prefix = digits.slice(0, PHONE_VISIBLE_PREFIX_DIGITS);
  const suffix = digits.slice(-PHONE_VISIBLE_SUFFIX_DIGITS);
  return `+${prefix} ${MASK} ${suffix}`;
}
