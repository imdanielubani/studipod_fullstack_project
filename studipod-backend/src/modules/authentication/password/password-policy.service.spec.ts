import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../../config/app.config';
import type { authConfig } from '../../../config/auth.config';
import { BreachedPasswordChecker, containsSuffix } from './breached-password.checker';
import { PasswordHasher } from './password-hasher.service';
import { checkLocalRules, personalFragments, PasswordPolicy } from './password-policy.service';

const owner = { email: 'daniel.ubani@studipod.com', firstName: 'Daniel', lastName: 'Ubani' };

// Low-cost parameters keep the suite fast; production uses ARGON2_* values.
const hasher = new PasswordHasher({
  passwordHashing: { memoryKib: 1024, timeCost: 1, parallelism: 1 },
} as ConfigType<typeof appConfig>);

class FakeBreaches extends BreachedPasswordChecker {
  constructor(private readonly breached: readonly string[]) {
    super({ breachedPasswordCheckEnabled: true } as ConfigType<typeof authConfig>);
  }
  override isBreached(password: string): Promise<boolean> {
    return Promise.resolve(this.breached.includes(password));
  }
}

describe('password policy', () => {
  it('collects names and email fragments of three or more characters', () => {
    expect(personalFragments(owner)).toEqual(
      expect.arrayContaining(['daniel', 'ubani', 'daniel.ubani']),
    );
    expect(
      personalFragments({ email: 'jo.li@studipod.com', firstName: 'Jo', lastName: 'Li' }),
    ).toEqual(['jo.li']);
  });

  it('applies the length limits by character, not byte', () => {
    expect(checkLocalRules('short', owner)).toBe('TOO_SHORT');
    expect(checkLocalRules('x'.repeat(129), owner)).toBe('TOO_LONG');
    expect(checkLocalRules('🔒'.repeat(12), owner)).toBeNull();
  });

  it('rejects passwords containing personal information, case-insensitively', () => {
    expect(checkLocalRules('MyNameIsDANIEL-2026', owner)).toBe('CONTAINS_PERSONAL_INFO');
    expect(checkLocalRules('violet-harbour-lantern', owner)).toBeNull();
  });

  it('rejects the current and recent passwords, then breached ones', async () => {
    const policy = new PasswordPolicy(hasher, new FakeBreaches(['correct horse battery']));
    const previousHashes = [await hasher.hash('violet-harbour-lantern')];

    await expect(
      policy.firstViolation('violet-harbour-lantern', { ...owner, previousHashes }),
    ).resolves.toBe('RECENTLY_USED');
    await expect(
      policy.firstViolation('correct horse battery', { ...owner, previousHashes }),
    ).resolves.toBe('BREACHED');
    await expect(
      policy.firstViolation('copper-meadow-signal', { ...owner, previousHashes }),
    ).resolves.toBeNull();
  });

  it('only checks the five most recent passwords', async () => {
    const policy = new PasswordPolicy(hasher, new FakeBreaches([]));
    const hashes = await Promise.all(
      [
        'first-old-password',
        'b-password-two',
        'c-password-three',
        'd-password-four',
        'e-password-five',
        'f-password-six',
      ].map((password) => hasher.hash(password)),
    );
    await expect(
      policy.firstViolation('f-password-six', { ...owner, previousHashes: hashes }),
    ).resolves.toBeNull();
  });
});

describe('breached password response parsing', () => {
  it('matches a suffix with a positive count and ignores padding entries', () => {
    const body = 'ABC123:5\r\nDEF456:0\nFFF000:12';
    expect(containsSuffix(body, 'ABC123')).toBe(true);
    expect(containsSuffix(body, 'DEF456')).toBe(false);
    expect(containsSuffix(body, '999999')).toBe(false);
  });

  it('skips the check when disabled', async () => {
    const checker = new BreachedPasswordChecker({
      breachedPasswordCheckEnabled: false,
    } as ConfigType<typeof authConfig>);
    await expect(checker.isBreached('password')).resolves.toBe(false);
  });
});

describe('password hasher', () => {
  it('verifies matching passwords, rejects others and malformed hashes', async () => {
    const hash = await hasher.hash('copper-meadow-signal');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(hasher.verify(hash, 'copper-meadow-signal')).resolves.toBe(true);
    await expect(hasher.verify(hash, 'something-else')).resolves.toBe(false);
    await expect(hasher.verify('not-a-hash', 'x')).resolves.toBe(false);
    await expect(hasher.verifyAgainstDummy('anything')).resolves.toBe(false);
  });

  it('asks for a rehash when stored parameters are weaker than configured', async () => {
    const stronger = new PasswordHasher({
      passwordHashing: { memoryKib: 2048, timeCost: 2, parallelism: 1 },
    } as ConfigType<typeof appConfig>);
    const weakHash = await hasher.hash('copper-meadow-signal');
    expect(stronger.needsRehash(weakHash)).toBe(true);
    expect(hasher.needsRehash(weakHash)).toBe(false);
  });
});
