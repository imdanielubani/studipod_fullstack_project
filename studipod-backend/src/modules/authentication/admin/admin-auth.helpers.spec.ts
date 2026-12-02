import { parseInput } from '../../../cli/create-administrator.input';
import { findReusedSecrets, findSecretProblems } from '../auth-secrets.check';
import { maskEmail, normaliseEmail } from './admin-sign-in.service';

describe('admin auth helpers', () => {
  it('masks emails the same way as the dashboard', () => {
    expect(maskEmail('daniel.ubani@studipod.com')).toBe('d••••@studipod.com');
    expect(maskEmail('no-at-sign')).toBe('••••');
    expect(normaliseEmail('  Daniel.Ubani@StudiPod.com ')).toBe('daniel.ubani@studipod.com');
  });

  it('accepts local secrets but rejects placeholders and short values when deployed', () => {
    expect(findSecretProblems({ A: 'short' }, false)).toEqual([]);
    expect(findSecretProblems({ A: '' }, false)).toEqual(['A is not set']);
    expect(findSecretProblems({ A: 'change-me-run-generate-secrets-xxxxxxxx' }, true)).toEqual([
      'A still contains a placeholder',
    ]);
    expect(findSecretProblems({ A: 'too-short' }, true)).toEqual([
      'A must be at least 32 characters',
    ]);
    expect(findSecretProblems({ A: 'k'.repeat(48) }, true)).toEqual([]);
  });

  it('refuses to share a secret between token kinds', () => {
    const distinct = {
      admin: { accessSecret: 'a', refreshSecret: 'b' },
      candidate: { accessSecret: 'c', refreshSecret: 'd' },
    };
    expect(findReusedSecrets(distinct)).toEqual([]);
    expect(
      findReusedSecrets({ ...distinct, candidate: { accessSecret: 'a', refreshSecret: 'd' } }),
    ).toEqual(['JWT_ADMIN_ACCESS_SECRET and JWT_ACCESS_SECRET must differ']);
    expect(
      findReusedSecrets({ ...distinct, admin: { accessSecret: 'b', refreshSecret: 'b' } }),
    ).toEqual(['JWT_ADMIN_ACCESS_SECRET and JWT_ADMIN_REFRESH_SECRET must differ']);
    // Unset secrets are reported once by findSecretProblems, not as duplicates.
    expect(
      findReusedSecrets({ ...distinct, candidate: { accessSecret: '', refreshSecret: '' } }),
    ).toEqual([]);
  });

  it('validates the create-administrator command input', () => {
    const args = [
      '--email',
      ' Jane.Doe@StudiPod.com ',
      '--first-name',
      'Jane',
      '--last-name',
      'Doe',
    ];
    expect(parseInput(args, 'studipod.com')).toEqual({
      email: 'jane.doe@studipod.com',
      firstName: 'Jane',
      lastName: 'Doe',
      role: 'super-admin',
    });
    expect(() =>
      parseInput(
        ['--email', 'jane@gmail.com', '--first-name', 'J', '--last-name', 'D'],
        'studipod.com',
      ),
    ).toThrow('@studipod.com');
    expect(() => parseInput(['--email', 'jane@studipod.com'], 'studipod.com')).toThrow(
      '--first-name',
    );
    expect(() => parseInput(['--unknown', 'x'], 'studipod.com')).toThrow();
  });
});
