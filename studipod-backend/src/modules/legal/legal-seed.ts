import type { LegalKey } from './legal.constants';

/**
 * The texts StudiPod started with: the Privacy policy draft and short holding texts for the
 * others, written in Markdown. Each becomes version 1 the first time the API starts; after
 * that administrators edit and publish them in Admin & Security › Legal documents.
 */
export const LEGAL_SEED: Readonly<Record<LegalKey, { title: string; body: string }>> = {
  terms: {
    title: 'Terms of service',
    body: holding('Terms of service'),
  },
  privacy: {
    title: 'Privacy policy',
    body: [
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
    ].join('\n'),
  },
  cookies: {
    title: 'Cookie policy',
    body: holding('Cookie policy'),
  },
  community: {
    title: 'Community guidelines',
    body: holding('Community guidelines'),
  },
  'acceptable-use': {
    title: 'Acceptable use for resources and groups',
    body: holding('Acceptable use policy'),
  },
};

function holding(name: string): string {
  return [
    `StudiPod’s legal adviser is finalising the ${name}. The full document will appear here once it’s final.`,
    '',
    'Questions in the meantime? Email [privacy@studipod.com](mailto:privacy@studipod.com).',
  ].join('\n');
}
