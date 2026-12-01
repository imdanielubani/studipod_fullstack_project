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
    expect(checkLocalRules('Short-1', owner)).toBe('TOO_SHORT');
    expect(checkLocalRules(`A-${'x'.repeat(127)}`, owner)).toBe('TOO_LONG');
    // 12 characters: 10 emoji, an uppercase letter and a special character.
    expect(checkLocalRules(`${'🔒'.repeat(10)}A!`, owner)).toBeNull();
  });

  it('requires at least one uppercase letter, including accented ones', () => {
    expect(checkLocalRules('violet-harbour-lantern', owner)).toBe('NO_UPPERCASE');
    expect(checkLocalRules('Violet-harbour-lantern', owner)).toBeNull();
    expect(checkLocalRules('Éclair-harbour-lantern', owner)).toBeNull();
  });

  it('requires a special character: anything that is not a letter, digit or space', () => {
    expect(checkLocalRules('VioletHarbourLantern92', owner)).toBe('NO_SPECIAL_CHARACTER');
    expect(checkLocalRules('Violet Harbour Lantern', owner)).toBe('NO_SPECIAL_CHARACTER');
    for (const special of ['!', '@', '#', '$', '%', '&', '*', '-', '_', '.', '?', '£']) {
      expect(checkLocalRules(`VioletHarbour${special}92`, owner)).toBeNull();
    }
  });

  it('reports rules in order: length, uppercase, special character, personal info', () => {
    expect(checkLocalRules('daniel', owner)).toBe('TOO_SHORT');
    expect(checkLocalRules('daniel-is-great', owner)).toBe('NO_UPPERCASE');
    expect(checkLocalRules('DanielIsGreat2026', owner)).toBe('NO_SPECIAL_CHARACTER');
    expect(checkLocalRules('MyNameIsDANIEL-2026', owner)).toBe('CONTAINS_PERSONAL_INFO');
  });

  it('checks for known breaches only after the local rules pass', async () => {
    const policy = new PasswordPolicy(new FakeBreaches(['Correct-horse-battery']));
    await expect(policy.firstViolation('Correct-horse-battery', owner)).resolves.toBe('BREACHED');
    await expect(policy.firstViolation('correct-horse-battery', owner)).resolves.toBe(
      'NO_UPPERCASE',
    );
    await expect(policy.firstViolation('Copper-meadow-signal', owner)).resolves.toBeNull();
  });

  it('allows reusing a previous password (no history rule)', async () => {
    const policy = new PasswordPolicy(new FakeBreaches([]));
    await expect(policy.firstViolation('Violet-harbour-lantern-92', owner)).resolves.toBeNull();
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
