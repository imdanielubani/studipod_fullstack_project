import type { CatalogueSnapshot } from '../../catalogue/catalogue-snapshot';

// The candidate's own words and study preferences for Users › profile › About: what they
// set in onboarding and Settings › Profile and Location. Read only.

export type PartnerLevel = 'similar' | 'any';

export interface AboutAnswers {
  readonly location?: { readonly homeCountry?: string; readonly regionId?: string };
  readonly profession?: { readonly about?: unknown };
  readonly 'study-style'?: { readonly sessionMinutes?: unknown; readonly partnerLevel?: unknown };
}

export interface ProfileExtrasView {
  /** Their state or region ("London"); null without one, or when it isn't in the catalogue. */
  readonly region: string | null;
  /** "About you": plain text, shown as text. */
  readonly aboutYou: string | null;
  /** Usual session length in minutes. */
  readonly sessionMinutes: number | null;
  readonly partnerLevel: PartnerLevel | null;
}

const PARTNER_LEVELS: readonly PartnerLevel[] = ['similar', 'any'];

/** Only well formed values: anything else in the stored answers reads as not given. */
export function profileExtrasOf(
  answers: AboutAnswers,
  catalogue: CatalogueSnapshot,
): ProfileExtrasView {
  const { location, profession } = answers;
  const style = answers['study-style'];
  const region =
    location?.homeCountry && location.regionId
      ? catalogue.region(location.homeCountry, location.regionId)
      : null;
  const about = profession?.about;
  const minutes = style?.sessionMinutes;
  const level = style?.partnerLevel;
  return {
    region: region?.name ?? null,
    aboutYou: typeof about === 'string' && about.trim() ? about : null,
    sessionMinutes: typeof minutes === 'number' && Number.isInteger(minutes) ? minutes : null,
    partnerLevel: PARTNER_LEVELS.find((item) => item === level) ?? null,
  };
}
