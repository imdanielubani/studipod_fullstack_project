import { describe, expect, it } from 'vitest';

import { buildProfile } from '@tests/support/account/test-utils';
import { accountProfileSchema } from './contract';

describe('accountProfileSchema', () => {
  it('keeps a valid photo URL', () => {
    const photoUrl = 'https://cdn.studipod.com/admins/adm_1/photo-1.webp';
    expect(accountProfileSchema.parse(buildProfile({ photoUrl })).photoUrl).toBe(photoUrl);
  });

  it('shows initials instead of failing when the photo URL is malformed', () => {
    const parsed = accountProfileSchema.safeParse({ ...buildProfile(), photoUrl: 'cdn.example/x' });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.photoUrl).toBeNull();
  });

  it('accepts a profile from a backend without photos', () => {
    const { photoUrl: _photoUrl, ...withoutPhoto } = buildProfile();
    expect(accountProfileSchema.safeParse(withoutPhoto).success).toBe(true);
  });
});
