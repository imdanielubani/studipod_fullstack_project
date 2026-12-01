import type { Country, CountryCode } from '../../api';

/** Default tiles, row-major across 3 columns (design 11 · Where you are). */
export const DEFAULT_COUNTRIES: readonly CountryCode[] = [
  'GB',
  'IE',
  'US',
  'CA',
  'AU',
  'NZ',
  'NG',
  'IN',
  'ZA',
];

/** Phones show only the first six of the defaults (New Zealand, India and South Africa drop). */
export const PHONE_HIDDEN_COUNTRIES: ReadonlySet<CountryCode> = new Set(['NZ', 'IN', 'ZA']);

/** Preselected when the candidate has no saved answer. */
export const PRESELECTED_COUNTRY: CountryCode = 'GB';

const displayNames = new Intl.DisplayNames(['en-GB'], { type: 'region' });

export type CountryLookup = (code: CountryCode) => Country;

/** Country names from the catalogue, falling back to the browser's names while it loads. */
export function createCountryLookup(catalogue: readonly Country[] | undefined): CountryLookup {
  const byCode = new Map((catalogue ?? []).map((country) => [country.code, country]));
  return (code) =>
    byCode.get(code) ?? {
      code,
      name: displayNames.of(code) ?? code,
      shortName: code === 'GB' ? 'UK' : code,
    };
}

/** Lower case without accents, so "cote" finds "Côte d’Ivoire". */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('en-GB')
    .trim();
}

/** Toggles a code, keeping the order in which countries were chosen. */
export function toggleCode(codes: readonly CountryCode[], code: CountryCode): CountryCode[] {
  return codes.includes(code) ? codes.filter((item) => item !== code) : [...codes, code];
}
