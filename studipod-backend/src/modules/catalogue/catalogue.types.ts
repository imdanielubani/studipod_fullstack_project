// Shapes of the onboarding catalogue, as served to the webapp
// (studipod-webapp src/features/onboarding/api/contract.ts).

export interface Country {
  readonly code: string;
  readonly name: string;
  /** Short name used where space is tight ("UK"); otherwise the ISO code. */
  readonly shortName: string;
}

export interface RegionTimezone {
  readonly id: string;
  readonly name: string;
}

export interface Region {
  readonly id: string;
  readonly name: string;
  readonly timezones: readonly RegionTimezone[];
}

export interface RegionCatalogue {
  readonly kind: 'region' | 'state';
  readonly regions: readonly Region[];
}

export interface CatalogueItem {
  readonly id: string;
  readonly label: string;
  readonly meta?: string;
  readonly shortLabel?: string;
}

/** A profession group, chosen before the profession on onboarding step 3. */
export interface ProfessionCategory {
  readonly id: string;
  readonly label: string;
}

/** One profession with the category it belongs to. */
export interface Profession {
  readonly id: string;
  readonly label: string;
  readonly categoryId: string;
}

export interface Exam {
  readonly id: string;
  readonly name: string;
  readonly country: string;
}

export interface Language {
  readonly code: string;
  readonly name: string;
}
