export const ADMIN_CATALOGUE_AUDIT = {
  examAdded: 'catalogue.exam.added',
  examEdited: 'catalogue.exam.edited',
  examHidden: 'catalogue.exam.hidden',
  examShown: 'catalogue.exam.shown',
  examDeleted: 'catalogue.exam.deleted',
  professionAdded: 'catalogue.profession.added',
  professionEdited: 'catalogue.profession.edited',
  professionHidden: 'catalogue.profession.hidden',
  professionShown: 'catalogue.profession.shown',
  professionDeleted: 'catalogue.profession.deleted',
  levelAdded: 'catalogue.level.added',
  levelEdited: 'catalogue.level.edited',
  levelsReordered: 'catalogue.level.reordered',
  levelDeleted: 'catalogue.level.deleted',
  groupAdded: 'catalogue.group.added',
  groupRenamed: 'catalogue.group.renamed',
  groupDeleted: 'catalogue.group.deleted',
  languageAdded: 'catalogue.language.added',
  languageEdited: 'catalogue.language.edited',
  languageHidden: 'catalogue.language.hidden',
  languageShown: 'catalogue.language.shown',
  countryHidden: 'catalogue.country.hidden',
  countryShown: 'catalogue.country.shown',
  regionAdded: 'catalogue.region.added',
  regionEdited: 'catalogue.region.edited',
  regionDeleted: 'catalogue.region.deleted',
  requestAdded: 'catalogue.request.added',
  requestMatched: 'catalogue.request.matched',
  requestDeclined: 'catalogue.request.declined',
} as const;

export const DECLINE_REASONS = ['not-supported', 'duplicate', 'spam-or-unclear'] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];
export const DECLINE_REASON_TEXT: Record<DeclineReason, string> = {
  'not-supported': 'It isn’t something StudiPod supports yet.',
  duplicate: 'It’s already in the list under another name.',
  'spam-or-unclear': 'We couldn’t tell what it was.',
};

/** URL-safe id from a name: "Final FRCA" → "final-frca". */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70) || 'item'
  );
}

/** A valid IANA time zone in this runtime. */
export function isTimeZone(id: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: id });
    return true;
  } catch {
    return false;
  }
}
