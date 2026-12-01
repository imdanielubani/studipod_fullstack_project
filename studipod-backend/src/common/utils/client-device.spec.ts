import { describeDevice, maskIpAddress, maskPhone, UNKNOWN_DEVICE_LABEL } from './client-device';

const AGENTS = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  safariIpad:
    'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:132.0) Gecko/20100101 Firefox/132.0',
  chromeAndroidPhone:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeAndroidTablet:
    'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('describeDevice', () => {
  it.each([
    [AGENTS.chromeWindows, 'Chrome on Windows', 'DESKTOP'],
    [AGENTS.edgeWindows, 'Edge on Windows', 'DESKTOP'],
    [AGENTS.safariIphone, 'Safari on iPhone', 'MOBILE'],
    [AGENTS.safariIpad, 'Safari on iPad', 'TABLET'],
    [AGENTS.firefoxMac, 'Firefox on macOS', 'DESKTOP'],
    [AGENTS.chromeAndroidPhone, 'Chrome on Android', 'MOBILE'],
    [AGENTS.chromeAndroidTablet, 'Chrome on Android', 'TABLET'],
  ])('describes %s', (userAgent, label, kind) => {
    expect(describeDevice(userAgent)).toEqual({ label, kind });
  });

  it('falls back when the browser or system is unknown', () => {
    expect(describeDevice(null)).toEqual({ label: UNKNOWN_DEVICE_LABEL, kind: 'DESKTOP' });
    expect(describeDevice('curl/8.5.0').label).toBe(UNKNOWN_DEVICE_LABEL);
    expect(describeDevice('SomeBot (Linux)').label).toBe('Linux');
  });
});

describe('maskIpAddress', () => {
  it('hides the third part of an IPv4 address', () => {
    expect(maskIpAddress('102.89.14.7')).toBe('102.89.•••.7');
    expect(maskIpAddress('::ffff:41.58.200.7')).toBe('41.58.•••.7');
  });

  it('keeps only the network prefix of an IPv6 address', () => {
    expect(maskIpAddress('2001:db8:85a3::8a2e:370:7334')).toBe('2001:db8:•••');
  });

  it('returns null when unknown', () => {
    expect(maskIpAddress(null)).toBeNull();
  });
});

describe('maskPhone', () => {
  it('shows only the first 3 and last 4 digits', () => {
    expect(maskPhone('+234 803 123 4214')).toBe('+234 ••• 4214');
    expect(maskPhone('+2348031234214')).toBe('+234 ••• 4214');
  });

  it('returns null when no phone is saved', () => {
    expect(maskPhone(null)).toBeNull();
  });
});
