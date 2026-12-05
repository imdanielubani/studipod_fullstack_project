import { DeactivationRequestStatus, UserStatus } from '../../../database/prisma/generated/client';
import {
  deviceName,
  initialsOf,
  listStatus,
  maskEmail,
  referenceDigits,
  userReference,
} from './admin-users-present';

describe('admin users presentation', () => {
  it('builds the user reference from the random end of the id', () => {
    expect(userReference('0193a0b4-6f1e-7c3a-9d2e-5b8f2f81c0aa')).toBe('usr_2f81c0aa');
  });

  it('reads a user reference back, ignoring case and spaces', () => {
    expect(referenceDigits(' USR_2F81C0AA ')).toBe('2f81c0aa');
    expect(referenceDigits('usr_2f81c0a')).toBeNull();
    expect(referenceDigits('chiamaka')).toBeNull();
  });

  it('masks an email to its first letters and top-level domain', () => {
    expect(maskEmail('chiamaka.eze@gmail.com')).toBe('c•••@g•••.com');
    expect(maskEmail('r@outlook.co.uk')).toBe('r•••@o•••.uk');
    expect(maskEmail('broken')).toBe('•••');
  });

  it('makes initials from both names', () => {
    expect(initialsOf('chiamaka', 'Eze')).toBe('CE');
    expect(initialsOf('', '')).toBe('?');
  });

  it('picks the most serious status', () => {
    const base = {
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
      deactivationStatus: null,
    };
    expect(listStatus(base)).toBe('active');
    expect(listStatus({ ...base, emailVerifiedAt: null })).toBe('pending');
    expect(listStatus({ ...base, deactivationStatus: DeactivationRequestStatus.PENDING })).toBe(
      'deactivation-requested',
    );
    expect(listStatus({ ...base, deactivationStatus: DeactivationRequestStatus.DECLINED })).toBe(
      'active',
    );
    expect(listStatus({ ...base, status: UserStatus.SUSPENDED, emailVerifiedAt: null })).toBe(
      'suspended',
    );
    expect(listStatus({ ...base, status: UserStatus.BLOCKED })).toBe('blocked');
    expect(listStatus({ ...base, status: UserStatus.DEACTIVATED })).toBe('deactivated');
  });

  it('names the browser and system from a User-Agent', () => {
    const chrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
    const iphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    expect(deviceName(chrome)).toBe('Chrome on Windows');
    expect(deviceName(iphone)).toBe('Safari on iPhone');
    expect(deviceName(null)).toBeNull();
    expect(deviceName('curl/8.0')).toBeNull();
  });
});
