import type { LegalDocument, LegalDocumentKey } from '@/features/legal/api/contract';

/** When the sample documents were published (sample: all on the same day). */
export const SAMPLE_LEGAL_PUBLISHED_AT = '2026-11-01T09:00:00.000Z';

const holding = (name: string) =>
  [
    `StudiPod’s legal adviser is finalising the ${name}. The full document will appear here once it’s final.`,
    '',
    'Questions in the meantime? Email [privacy@studipod.com](mailto:privacy@studipod.com).',
  ].join('\n');

const PRIVACY = [
  '_Legal text to be finalised by StudiPod’s legal adviser._',
  '',
  '## The short version',
  '',
  '- We use your exams, subjects and availability to match you with partners.',
  '- Partners see your full name, profession, educational level and exams, but never your email.',
  '- Your private notes are only visible to you.',
  '- Video calls are not recorded.',
  '- You can download or delete your data at any time in Settings.',
  '',
  '## 1. What we collect',
  '',
  'Account details, profile, exams, availability, sessions and messages, plus basic device information for security.',
  '',
  '## 2. How we use it',
  '',
  'To run the service, match partners, keep accounts safe and, if you allow it, improve matching.',
  '',
  '## 3. Who we share it with',
  '',
  'Partners you practise with (your public profile), and service providers that host our systems and process payments.',
  '',
  '## Questions',
  '',
  'Questions about your data? Email [privacy@studipod.com](mailto:privacy@studipod.com).',
].join('\n');

const sample = (key: LegalDocumentKey, title: string, body: string): LegalDocument => ({
  key,
  title,
  version: 1,
  publishedAt: SAMPLE_LEGAL_PUBLISHED_AT,
  body,
});

/** The texts StudiPod starts with (the same as the API's version 1), for sample mode. */
export const SAMPLE_LEGAL_DOCUMENTS: readonly LegalDocument[] = [
  sample('terms', 'Terms of service', holding('Terms of service')),
  sample('privacy', 'Privacy policy', PRIVACY),
  sample('cookies', 'Cookie policy', holding('Cookie policy')),
  sample('community', 'Community guidelines', holding('Community guidelines')),
  sample(
    'acceptable-use',
    'Acceptable use for resources and groups',
    holding('Acceptable use policy'),
  ),
];
