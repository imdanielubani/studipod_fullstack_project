import type { ShellIconName } from '@/components/ui/icon';

/** A text post's colour (design: green, amber, blue and rose cards). */
export type PostTone = 'success' | 'warning' | 'brand' | 'accent';

export type ProfilePost =
  | {
      id: string;
      kind: 'photo';
      src: string;
      /** Describes the photo for screen readers. */
      alt: string;
      /** A post with several photos shows the stacked-pages mark. */
      isMultiple?: boolean;
    }
  | {
      id: string;
      kind: 'text' | 'question';
      text: string;
      /** Phones: the same post in fewer words, so it fits the smaller square. */
      short: string;
      tone: PostTone;
      /** The faint mark in the corner. */
      icon: ShellIconName;
    };

const NOTES: ProfilePost = {
  id: 'p-notes',
  kind: 'photo',
  src: '/images/profile/notes.webp',
  alt: 'Handwritten notes on ultrasound and the Doppler effect',
  isMultiple: true,
};
const CARDIAC: ProfilePost = {
  id: 'p-cardiac',
  kind: 'photo',
  src: '/images/profile/cardiac.webp',
  alt: 'A tablet showing a graph of cardiac output during exercise',
};

/**
 * Your own posts and saved posts (design 25B · Account). Sample content only: posting is
 * not built yet, so nothing here is fetched or saved.
 */
export const SAMPLE_POSTS: readonly ProfilePost[] = [
  NOTES,
  {
    id: 'p-mock',
    kind: 'text',
    text: 'Finished my first full mock oral with Sarah Kelly. 40 minutes, no notes.',
    short: 'First full mock oral done.',
    tone: 'success',
    icon: 'sparkle',
  },
  {
    id: 'p-doses',
    kind: 'question',
    text: 'How do you all revise drug doses without it turning into a list?',
    short: 'Drug doses without a list?',
    tone: 'warning',
    icon: 'info',
  },
  CARDIAC,
  {
    id: 'p-oxygen',
    kind: 'text',
    text: 'Oxygen cascade, the numbers I actually need, and where each one drops.',
    short: 'Oxygen cascade numbers.',
    tone: 'brand',
    icon: 'card',
  },
  {
    id: 'p-aloud',
    kind: 'text',
    text: 'Say the answer out loud before you read it. You remember twice as much.',
    short: 'Say it out loud first.',
    tone: 'accent',
    icon: 'check',
  },
];

export const SAMPLE_SAVED: readonly ProfilePost[] = [
  {
    id: 's-drugs',
    kind: 'text',
    text: 'Five pharmacology drugs I always mix up, and the one line that fixed each.',
    short: 'Five drugs I mix up.',
    tone: 'brand',
    icon: 'card',
  },
  { ...NOTES, id: 's-notes' },
  {
    id: 's-teach',
    kind: 'text',
    text: 'Teach a topic back to your partner in two minutes. If you can’t, you don’t know it yet.',
    short: 'Teach it back in two minutes.',
    tone: 'accent',
    icon: 'check',
  },
  { ...CARDIAC, id: 's-cardiac' },
  {
    id: 's-artefacts',
    kind: 'question',
    text: 'Which ultrasound artefacts actually come up in the oral? I keep seeing different lists.',
    short: 'Which artefacts come up?',
    tone: 'warning',
    icon: 'info',
  },
];

export const SAMPLE_HIGHLIGHTS = [
  { id: 'physics', src: '/images/profile/notes.webp' },
  { id: 'mockOrals', src: '/images/profile/mock-orals.webp' },
] as const;

export const SAMPLE_FOLLOWERS = 96;
export const SAMPLE_FOLLOWING = 88;
/** When the sample account joined (shown under About). */
export const SAMPLE_JOINED = '2026-09-02';
