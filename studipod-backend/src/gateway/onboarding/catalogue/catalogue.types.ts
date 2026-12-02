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

export interface Exam {
  readonly id: string;
  readonly name: string;
  readonly country: string;
}

export interface Language {
  readonly code: string;
  readonly name: string;
}
