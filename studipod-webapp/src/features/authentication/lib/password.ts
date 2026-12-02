/**
 * Candidate password rules: at least 8 characters, a letter, a number and a special
 * character (anything that is not a letter, digit or space, e.g. ! ? # @ £).
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRule = 'length' | 'letter' | 'number' | 'special';

export const PASSWORD_RULES: readonly PasswordRule[] = ['length', 'letter', 'number', 'special'];

const LETTER = /\p{L}/u;
const NUMBER = /\p{Nd}/u;
const SPECIAL = /[^\p{L}\p{Nd}\s]/u;

export function checkPasswordRules(password: string): Record<PasswordRule, boolean> {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH,
    letter: LETTER.test(password),
    number: NUMBER.test(password),
    special: SPECIAL.test(password),
  };
}

export function meetsPasswordRules(password: string): boolean {
  const rules = checkPasswordRules(password);
  return (
    rules.length &&
    rules.letter &&
    rules.number &&
    rules.special &&
    password.length <= PASSWORD_MAX_LENGTH
  );
}

export type PasswordScore = 1 | 2 | 3 | 4;

/** Advice shown under the strength meter, most important first. */
export type PasswordHint = 'common' | 'personal' | 'pattern' | 'longer' | 'capitals';

export type PasswordAssessment = { score: PasswordScore; hint: PasswordHint | null };

/** Words the candidate has already typed into the form (name, email). */
export type PasswordContext = readonly (string | null | undefined)[];

/**
 * Passwords that meet the rules but are among the first an attacker tries. Compared after
 * dropping leading and trailing digits and symbols and undoing look-alike swaps (P@ssw0rd → password).
 */
const COMMON_WORDS = new Set([
  'password',
  'passw',
  'pass',
  'qwerty',
  'qwertyuiop',
  'letmein',
  'welcome',
  'admin',
  'administrator',
  'iloveyou',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'starwars',
  'superman',
  'batman',
  'trustno',
  'master',
  'shadow',
  'michael',
  'jessica',
  'charlie',
  'liverpool',
  'chelsea',
  'arsenal',
  'abc',
  'abcdef',
  'abcdefg',
  'abcdefgh',
  'asdfgh',
  'zxcvbn',
  'changeme',
  'secret',
  'login',
  'hello',
  'freedom',
  'whatever',
  'studipod',
  'student',
  'doctor',
  'nurse',
  'medicine',
  'exam',
]);

const LOOK_ALIKES: Record<string, string> = {
  '@': 'a',
  '4': 'a',
  '3': 'e',
  '1': 'i',
  '!': 'i',
  '0': 'o',
  $: 's',
  '5': 's',
  '7': 't',
};

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
const PATTERN_LENGTH = 4;
const PERSONAL_MIN_LENGTH = 3;

function isCommon(password: string): boolean {
  const core = password.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  const plain = [...core.toLowerCase()].map((char) => LOOK_ALIKES[char] ?? char).join('');
  return plain.length === 0 || COMMON_WORDS.has(plain);
}

/** "aaaa", "abcd", "4321", "qwer", "asdf". */
function hasPattern(password: string): boolean {
  const lower = password.toLowerCase();
  if (/(.)\1{2,}/u.test(lower)) return true;
  for (let start = 0; start + PATTERN_LENGTH <= lower.length; start += 1) {
    const chunk = lower.slice(start, start + PATTERN_LENGTH);
    const codes = [...chunk].map((char) => char.charCodeAt(0));
    const step = (codes[1] ?? 0) - (codes[0] ?? 0);
    const isRun =
      Math.abs(step) === 1 &&
      codes.every((code, i) => i === 0 || code - (codes[i - 1] ?? 0) === step);
    if (isRun && /^[a-z0-9]+$/u.test(chunk)) return true;
    const reversed = [...chunk].reverse().join('');
    if (KEYBOARD_ROWS.some((row) => row.includes(chunk) || row.includes(reversed))) return true;
  }
  return false;
}

function personalWords(context: PasswordContext): string[] {
  return context
    .flatMap(
      (value) =>
        (value ?? '')
          .toLowerCase()
          .split('@')[0]
          ?.split(/[^\p{L}\p{Nd}]+/u) ?? [],
    )
    .filter((word) => word.length >= PERSONAL_MIN_LENGTH);
}

function lengthPoints(length: number): number {
  if (length >= 20) return 4;
  if (length >= 16) return 3;
  if (length >= 12) return 2;
  if (length >= 10) return 1;
  return 0;
}

/**
 * How hard the password would be to guess, from 1 (too weak) to 4 (strong), with one piece
 * of advice. Length counts most; mixed case and a second special character add to it (one
 * is already required); common passwords, the
 * candidate's own name or email, and keyboard runs or repeats count against it. The meter is
 * advice only: the rules above decide whether a password is accepted.
 */
export function assessPassword(
  password: string,
  context: PasswordContext = [],
): PasswordAssessment {
  if (!meetsPasswordRules(password)) return { score: 1, hint: null };

  if (isCommon(password)) return { score: 1, hint: 'common' };

  const lower = password.toLowerCase();
  const isPersonal = personalWords(context).some((word) => lower.includes(word));
  const isPatterned = hasPattern(password);

  const hasMixedCase = /\p{Ll}/u.test(password) && /\p{Lu}/u.test(password);
  const hasExtraSpecial = (password.match(/[^\p{L}\p{Nd}\s]/gu)?.length ?? 0) >= 2;
  const points =
    lengthPoints(password.length) +
    Number(hasMixedCase) +
    Number(hasExtraSpecial) -
    Number(isPatterned);

  const rated: PasswordScore = points < 0 ? 1 : points <= 1 ? 2 : points <= 3 ? 3 : 4;
  // A password made from the candidate's own name or email is never better than Fair.
  const score: PasswordScore = isPersonal ? (Math.min(rated, 2) as PasswordScore) : rated;

  const hint = ((): PasswordHint | null => {
    if (isPersonal) return 'personal';
    if (isPatterned) return 'pattern';
    if (score === 4) return null;
    if (password.length < 12) return 'longer';
    if (!hasMixedCase) return 'capitals';
    return 'longer';
  })();

  return { score, hint };
}

/** Strength score only; see {@link assessPassword}. */
export function passwordStrength(password: string, context: PasswordContext = []): PasswordScore {
  return assessPassword(password, context).score;
}
