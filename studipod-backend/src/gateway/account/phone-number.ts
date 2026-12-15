import { CALLING_CODES, KEEPS_LEADING_ZERO, KNOWN_CALLING_CODES } from './calling-codes';

// Mobile numbers for Settings › Personal information, kept in E.164 ("+447700900123").
// Typed with a country code ("+44 7700 900123", "0044 7700 900123") they are read as they
// are; without one ("07700 900123") the country from onboarding decides the code.

const ALLOWED_CHARACTERS = /^[+\d\s().\-/]+$/;
const MAX_INPUT_LENGTH = 32;
/** E.164: at most 15 digits in all. */
const MAX_DIGITS = 15;
const MIN_NATIONAL_DIGITS = 6;
const MAX_NATIONAL_DIGITS = 13;
/** North American numbers have 10 digits after +1. */
const NANP_NATIONAL_DIGITS = 10;
const NANP_CODE = '1';
const MAX_CODE_DIGITS = 3;

/** The calling code an international number starts with (codes never prefix one another). */
function callingCodeOf(digits: string): string | null {
  for (let length = 1; length <= MAX_CODE_DIGITS; length += 1) {
    const code = digits.slice(0, length);
    if (KNOWN_CALLING_CODES.has(code)) return code;
  }
  return null;
}

function finish(code: string, nationalDigits: string): string | null {
  // "+44 07700 900123": the trunk 0 doesn't belong after the country code.
  const national =
    !KEEPS_LEADING_ZERO.has(code) && nationalDigits.startsWith('0')
      ? nationalDigits.slice(1)
      : nationalDigits;
  if (national.length < MIN_NATIONAL_DIGITS || national.length > MAX_NATIONAL_DIGITS) return null;
  if (code.length + national.length > MAX_DIGITS) return null;
  if (code === NANP_CODE && national.length !== NANP_NATIONAL_DIGITS) return null;
  if (/^0+$/.test(national)) return null;
  return `+${code}${national}`;
}

/**
 * The number in E.164, or null when it can't be a phone number. `homeCountry` (ISO alpha-2)
 * is only used when the number has no country code.
 */
export function toE164(input: string, homeCountry: string | null): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_INPUT_LENGTH || !ALLOWED_CHARACTERS.test(trimmed)) {
    return null;
  }
  // "+44 (0)7700 900123": the optional trunk 0 some people write in brackets.
  const cleaned = trimmed.replace(/\(0\)/g, '');
  const pluses = (cleaned.match(/\+/g) ?? []).length;
  const startsWithPlus = cleaned.startsWith('+');
  if (pluses > 1 || (pluses === 1 && !startsWithPlus)) return null;

  const digits = cleaned.replace(/\D/g, '');
  if (startsWithPlus || digits.startsWith('00')) {
    const international = startsWithPlus ? digits : digits.slice(2);
    const code = callingCodeOf(international);
    return code ? finish(code, international.slice(code.length)) : null;
  }

  const code = homeCountry ? CALLING_CODES[homeCountry.toUpperCase()] : undefined;
  if (!code) return null;
  const national =
    code === NANP_CODE && digits.length === NANP_NATIONAL_DIGITS + 1 && digits.startsWith('1')
      ? digits.slice(1)
      : digits;
  return finish(code, national);
}
