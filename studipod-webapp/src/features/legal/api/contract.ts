/** The legal documents everyone can read (Terms & privacy, and the sign-up links). */

/** Document keys, in reading order. They match `/settings/terms/<key>` and `/legal/<key>`. */
export const LEGAL_DOCUMENTS = [
  'terms',
  'privacy',
  'cookies',
  'community',
  'acceptable-use',
] as const;
export type LegalDocumentKey = (typeof LEGAL_DOCUMENTS)[number];

export function isLegalDocument(value: string): value is LegalDocumentKey {
  return (LEGAL_DOCUMENTS as readonly string[]).includes(value);
}

/** A published document in the list. */
export type LegalSummary = {
  key: string;
  title: string;
  version: number;
  /** ISO instant, shown as "Last updated". */
  publishedAt: string;
};

/** A published document with its Markdown text. */
export type LegalDocument = LegalSummary & { body: string };

export type LegalApi = {
  list(): Promise<LegalSummary[]>;
  get(key: LegalDocumentKey): Promise<LegalDocument>;
};

export const LEGAL_ERROR_CODES = {
  unavailable: 'LEGAL_UNAVAILABLE',
  notFound: 'NOT_FOUND',
} as const;
