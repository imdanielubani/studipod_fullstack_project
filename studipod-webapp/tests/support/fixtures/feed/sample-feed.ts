import { useFeedCache } from '@/features/feed/lib/feed-cache';
import type {
  FeedCollection,
  FeedComment,
  FeedPerson,
  FeedPost,
  FeedReel,
} from '@/features/feed/lib/types';

/**
 * Sample Feed content (design 20B · Feed), for development and tests without the API. With
 * the API, the lookups below answer from what the Feed loaded (feed-cache) first.
 */

const PHOTOS = {
  ultrasound: '/images/feed/ultrasound-notes.webp',
  cardiacOutput: '/images/feed/cardiac-output-tablet.webp',
  studyTable: '/images/feed/study-table.webp',
  heart: '/images/feed/heart-whiteboard.webp',
  oralPractice: '/images/feed/oral-practice.webp',
  diabetes: '/images/feed/diabetes-card.webp',
} as const;

export const FEED_PHOTOS = PHOTOS;

/** The signed-in candidate in the sample account. */
export const ME_ID = 'me';

const person = (
  value: Omit<FeedPerson, 'postCount' | 'followerCount' | 'followingCount'> &
    Partial<Pick<FeedPerson, 'postCount' | 'followerCount' | 'followingCount'>>,
): FeedPerson => ({ postCount: 0, followerCount: 0, followingCount: 0, ...value });

export const FEED_PEOPLE: readonly FeedPerson[] = [
  person({
    id: ME_ID,
    name: 'Daniel Ubani',
    initials: 'DU',
    tone: 'brand',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Medical doctor in London. Happy to be the examiner. I like running pharmacology and physiology mock questions.',
    location: 'London',
    joined: '2026-09-02',
    relationship: 'you',
    postCount: 12,
    followerCount: 96,
    followingCount: 88,
  }),
  person({
    id: 'chidi-okafor',
    name: 'Chidi Okafor',
    initials: 'CO',
    tone: 'green',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA oral on 15 Sep 2027. One-page notes on physics and pharmacology, plus the questions I get stuck on. Corrections always welcome.',
    location: 'Manchester',
    joined: '2026-10-06',
    relationship: 'partner',
    postCount: 38,
    followerCount: 214,
    followingCount: 180,
  }),
  person({
    id: 'sarah-kelly',
    name: 'Sarah Kelly',
    initials: 'SK',
    tone: 'rose',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Timed clinical stations twice a week. Ask me about the oxygen cascade.',
    location: 'Bristol',
    joined: '2026-05-03',
    relationship: 'partner',
    postCount: 18,
    followerCount: 204,
    followingCount: 131,
  }),
  person({
    id: 'rahul-patel',
    name: 'Rahul Patel',
    initials: 'RP',
    tone: 'amber',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Physics flashcards. Practising out loud every evening.',
    location: 'Birmingham',
    joined: '2026-07-21',
    relationship: 'partner',
    postCount: 11,
    followerCount: 158,
    followingCount: 97,
  }),
  person({
    id: 'ben-turner',
    name: 'Ben Turner',
    initials: 'BT',
    tone: 'navy',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Drawing the anatomy until it sticks. Whiteboard sessions on Sundays.',
    location: 'London',
    joined: '2026-04-11',
    relationship: 'partner',
    postCount: 15,
    followerCount: 189,
    followingCount: 120,
  }),
  person({
    id: 'grace-eze',
    name: 'Grace Eze',
    initials: 'GE',
    tone: 'slate',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA, September 2027.',
    location: 'Birmingham',
    joined: '2026-11-12',
    relationship: 'partner',
    postCount: 0,
    followerCount: 12,
    followingCount: 30,
  }),
  person({
    id: 'tom-walker',
    name: 'Tom Walker',
    initials: 'TW',
    tone: 'blue',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Mock orals with a timer and no notes.',
    location: 'Sheffield',
    joined: '2026-08-08',
    relationship: 'partner',
    postCount: 7,
    followerCount: 84,
    followingCount: 66,
  }),
  person({
    id: 'ifeoma-nwosu',
    name: 'Ifeoma Nwosu',
    initials: 'IN',
    tone: 'violet',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in September 2027. Happy to practise physiology any evening.',
    location: 'Leeds',
    joined: '2026-11-03',
    relationship: 'none',
    postCount: 21,
    followerCount: 143,
    followingCount: 160,
    reason: 'Study partner of Chidi Okafor',
  }),
  person({
    id: 'tunde-bakare',
    name: 'Tunde Bakare',
    initials: 'TB',
    tone: 'teal',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA written in March 2027. Sharing my viva notes as I go.',
    location: 'Lagos',
    country: 'Nigeria',
    joined: '2026-08-14',
    relationship: 'none',
    postCount: 34,
    followerCount: 210,
    followingCount: 188,
    reason: 'Partner of Sarah Kelly and Ben Turner',
  }),
  person({
    id: 'aisha-mohammed',
    name: 'Aisha Mohammed',
    initials: 'AM',
    tone: 'pink',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in September 2027. Pharmacology tables and memory tricks.',
    location: 'Birmingham',
    joined: '2026-10-21',
    relationship: 'none',
    postCount: 18,
    followerCount: 96,
    followingCount: 120,
    reason: 'Study partner of Rahul Patel',
  }),
  person({
    id: 'marcus-green',
    name: 'Marcus Green',
    initials: 'MG',
    tone: 'royal',
    profession: 'Software engineer',
    exam: 'AWS Solutions Architect',
    bio: 'Passed AWS Solutions Architect this month. Happy to share what worked.',
    location: 'Bristol',
    joined: '2026-07-02',
    relationship: 'none',
    postCount: 45,
    followerCount: 612,
    followingCount: 230,
    reason: 'AWS Solutions Architect, an exam you have',
  }),
  person({
    id: 'priya-shah',
    name: 'Priya Shah',
    initials: 'PS',
    tone: 'crimson',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in March 2027. Short reels on respiratory physiology.',
    location: 'Leicester',
    joined: '2026-06-18',
    relationship: 'none',
    postCount: 52,
    followerCount: 890,
    followingCount: 301,
    reason: 'Final FRCA, 2 posts this week',
  }),
  person({
    id: 'hannah-wright',
    name: 'Hannah Wright',
    initials: 'HW',
    tone: 'cyan',
    profession: 'Medical doctor',
    exam: 'Primary FRCA',
    bio: 'Primary FRCA in June 2027. New to StudiPod and looking for study partners.',
    location: 'Edinburgh',
    joined: '2026-12-01',
    relationship: 'none',
    postCount: 3,
    followerCount: 12,
    followingCount: 40,
    reason: 'Primary FRCA, new to StudiPod',
  }),
  person({
    id: 'kemi-adeyemi',
    name: 'Kemi Adeyemi',
    initials: 'KA',
    tone: 'amber',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in March 2027. Physics diagrams and mock viva clips.',
    location: 'London',
    joined: '2026-09-09',
    relationship: 'none',
    postCount: 27,
    followerCount: 154,
    followingCount: 171,
    reason: 'Study partner of Sarah Kelly',
  }),
  person({
    id: 'oliver-bennett',
    name: 'Oliver Bennett',
    initials: 'OB',
    tone: 'amber',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in May 2027. Weekend mock vivas, all welcome.',
    location: 'Cardiff',
    joined: '2026-10-15',
    relationship: 'none',
    postCount: 15,
    followerCount: 88,
    followingCount: 92,
    reason: 'Final FRCA, sitting in May 2027',
  }),
  person({
    id: 'fatima-bello',
    name: 'Fatima Bello',
    initials: 'FB',
    tone: 'violet',
    profession: 'Medical doctor',
    exam: 'Primary FRCA',
    bio: 'Primary FRCA in June 2027. An anatomy sketch every week.',
    location: 'Abuja',
    country: 'Nigeria',
    joined: '2026-09-24',
    relationship: 'none',
    postCount: 40,
    followerCount: 301,
    followingCount: 276,
    reason: 'Primary FRCA, sitting in June 2027',
  }),
  person({
    id: 'james-carter',
    name: 'James Carter',
    initials: 'JC',
    tone: 'navy',
    profession: 'Medical doctor',
    exam: 'Final FRCA',
    bio: 'Final FRCA in March 2027. Long cases and clinical photos.',
    location: 'Glasgow',
    joined: '2026-11-19',
    relationship: 'none',
    postCount: 29,
    followerCount: 176,
    followingCount: 150,
    reason: 'Final FRCA, 1 post this week',
  }),
  person({
    id: 'joseph-adeyemi',
    name: 'Joseph Adeyemi',
    initials: 'JA',
    tone: 'royal',
    profession: 'Pharmacist',
    exam: 'GPhC Registration Assessment',
    bio: 'Pharmacology notes every week.',
    location: 'Croydon',
    joined: '2026-04-30',
    relationship: 'none',
    postCount: 8,
    followerCount: 97,
    followingCount: 73,
  }),
];

const PEOPLE_BY_ID = new Map(FEED_PEOPLE.map((entry) => [entry.id, entry]));

/** Someone the Feed hasn't loaded yet: shown by initials until their details arrive. */
function unknownPerson(id: string): FeedPerson {
  return person({
    id,
    name: 'StudiPod member',
    initials: 'SM',
    tone: 'slate',
    profession: '',
    exam: '',
    bio: '',
    location: '',
    joined: '',
    relationship: 'none',
  });
}

/** The person with this id: as loaded from the API, else the sample's. */
export function feedPerson(id: string): FeedPerson {
  return findFeedPerson(id) ?? unknownPerson(id);
}

export function findFeedPerson(id: string): FeedPerson | undefined {
  return useFeedCache.getState().people[id] ?? PEOPLE_BY_ID.get(id);
}

const comment = (
  id: string,
  authorId: string,
  text: string,
  ago: string,
  likeCount = 0,
  replies?: readonly FeedComment[],
): FeedComment => ({ id, authorId, text, ago, likeCount, ...(replies ? { replies } : {}) });

export const FEED_POSTS: readonly FeedPost[] = [
  {
    id: 'post-chidi-ultrasound',
    authorId: 'chidi-okafor',
    caption:
      'My one-page summary of ultrasound physics for the oral: the Doppler equation, resolution and the common artefacts on one sheet. Tell me if I missed anything.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.ultrasound,
        alt: 'Handwritten one-page summary of ultrasound physics and the Doppler equation',
      },
      {
        id: 'm2',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet showing a graph of cardiac output during exercise',
      },
      {
        id: 'm3',
        kind: 'photo',
        src: PHOTOS.heart,
        alt: 'A whiteboard diagram of the heart with its chambers labelled',
      },
    ],
    aspect: '4:5',
    audience: 'exam',
    ago: '2 hours ago',
    likeCount: 24,
    likedById: 'sarah-kelly',
    commentCount: 8,
    shareCount: 3,
    comments: [
      comment('c1', 'sarah-kelly', 'This is brilliant. Saving it for Sunday’s mock.', '2h', 4, [
        comment('c1r1', 'chidi-okafor', 'Thank you, Sarah. Tell me how the mock goes.', '1h', 1),
      ]),
      comment(
        'c2',
        'rahul-patel',
        'Could you add aliasing? It came up in my last practice session.',
        '2h',
        2,
      ),
      comment('c3', 'ben-turner', 'The resolution section is so clear. Thank you.', '1h', 1),
      comment('c4', 'tom-walker', 'Printing this for the train tomorrow.', '1h'),
      comment('c5', 'grace-eze', 'Exactly what I needed this week.', '58m'),
      comment('c6', 'ifeoma-nwosu', 'Would love one of these for pharmacokinetics.', '45m', 3),
      comment('c7', 'priya-shah', 'The artefacts list is spot on.', '30m'),
      comment('c8', 'tunde-bakare', 'Adding this to my oral folder.', '12m'),
    ],
  },
  {
    id: 'post-marcus-aws',
    authorId: 'marcus-green',
    caption:
      'Passed the AWS Solutions Architect exam this morning. Practising out loud with a partner every week made the difference.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet on a desk next to an open notebook',
      },
    ],
    aspect: '4:5',
    audience: 'everyone',
    ago: '5 hours ago',
    likeCount: 58,
    likedById: 'rahul-patel',
    commentCount: 21,
    shareCount: 4,
    comments: [
      comment('c1', 'rahul-patel', 'Congratulations, Marcus. Well deserved.', '5h', 6),
      comment('c2', 'priya-shah', 'Practising out loud really works. Well done.', '4h', 3),
      comment('c3', 'oliver-bennett', 'Huge. How long did you prepare for?', '3h', 1),
    ],
  },
  {
    // Words only: a text post, with no photo or video.
    id: 'post-oliver-viva',
    authorId: 'oliver-bennett',
    caption:
      'The tip that finally fixed my viva nerves: answer the question you were asked in one sentence first, then build on it. My examiner said it made every answer easy to follow.\n\nTwo weeks of practising this with a partner changed how I sound under pressure. What structure works for you?',
    media: [],
    aspect: '4:5',
    audience: 'exam',
    ago: '4 hours ago',
    likeCount: 24,
    likedById: 'chidi-okafor',
    commentCount: 3,
    shareCount: 2,
    comments: [
      comment('c1', 'chidi-okafor', 'One sentence first. Writing that on my mirror.', '3h', 4),
    ],
  },
  {
    id: 'post-priya-cascade',
    authorId: 'priya-shah',
    caption: 'Three ways I remember the oxygen cascade. Save this one for your viva.',
    media: [
      {
        id: 'm1',
        kind: 'video',
        poster: PHOTOS.diabetes,
        alt: 'Priya Shah holding up a revision card',
        duration: '0:42',
        isReel: true,
      },
    ],
    aspect: '4:5',
    audience: 'everyone',
    ago: '3 hours ago',
    likeCount: 128,
    likedById: 'ben-turner',
    commentCount: 14,
    shareCount: 6,
    comments: [
      comment('c1', 'sarah-kelly', 'The cascade trick is so useful, thank you.', '3h', 5),
      comment('c2', 'rahul-patel', 'Saving this for the viva next month.', '2h', 2),
    ],
  },
  {
    id: 'post-sarah-stations',
    authorId: 'sarah-kelly',
    caption:
      'Question for anyone sitting in September: how are you practising the clinical stations? I do two timed sessions a week with partners and it still feels rushed. What helped you?',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet showing a graph of cardiac output during exercise',
      },
      {
        id: 'm2',
        kind: 'photo',
        src: PHOTOS.studyTable,
        alt: 'Three candidates studying with flashcards around a library table',
      },
      {
        id: 'm3',
        kind: 'photo',
        src: PHOTOS.oralPractice,
        alt: 'Two doctors celebrating after an oral exam practice',
      },
    ],
    aspect: '4:5',
    audience: 'exam',
    ago: '4 hours ago',
    likeCount: 13,
    isLikedByYou: true,
    likedById: 'chidi-okafor',
    commentCount: 15,
    shareCount: 1,
    comments: [
      comment(
        'c1',
        'ben-turner',
        'Record yourself once a week. Watching it back fixed my timing more than anything.',
        '4h',
        3,
      ),
      comment(
        'c2',
        'chidi-okafor',
        'Ten minutes per station, strictly, then two minutes of feedback.',
        '3h',
        2,
      ),
    ],
  },
  {
    id: 'post-rahul-cards',
    authorId: 'rahul-patel',
    caption:
      'Sunday flashcard session with partners. We swap decks every 20 minutes so nobody revises only their favourite topics.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.studyTable,
        alt: 'Three candidates studying with flashcards around a library table',
      },
    ],
    aspect: '16:9',
    audience: 'partners',
    ago: '6 hours ago',
    likeCount: 31,
    likedById: 'sarah-kelly',
    commentCount: 6,
    shareCount: 2,
    comments: [
      comment('c1', 'sarah-kelly', 'Swapping decks is such a good idea.', '6h', 2),
      comment('c2', 'ben-turner', 'Count me in next Sunday.', '5h'),
    ],
  },
  {
    id: 'post-ben-heart',
    authorId: 'ben-turner',
    caption:
      'Whiteboard Sunday: the heart, drawn from memory in five minutes. Then again until it is right.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.heart,
        alt: 'A doctor pointing at a whiteboard diagram of the heart',
      },
    ],
    aspect: '1:1',
    audience: 'exam',
    ago: '8 hours ago',
    likeCount: 47,
    likedById: 'chidi-okafor',
    commentCount: 9,
    shareCount: 5,
    comments: [
      comment(
        'c1',
        'chidi-okafor',
        'Drawing it from memory is the only thing that works for me too.',
        '7h',
        3,
      ),
      comment('c2', 'aisha-mohammed', 'Your labels are so neat.', '6h', 1),
    ],
    areCommentsOff: false,
  },
  {
    id: 'post-tom-oral',
    authorId: 'tom-walker',
    caption: 'Last mock oral before the real thing. No notes, a timer, and a very honest partner.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.oralPractice,
        alt: 'Two doctors high-fiving after an oral exam practice',
      },
    ],
    aspect: '4:5',
    audience: 'exam',
    ago: '1 day ago',
    likeCount: 62,
    likedById: 'sarah-kelly',
    commentCount: 11,
    shareCount: 3,
    comments: [comment('c1', 'sarah-kelly', 'You are ready. Good luck, Tom.', '1d', 7)],
  },
];

/** Your own posts (shown on your profile and in Edit post). */
export const MY_POSTS: readonly FeedPost[] = [
  {
    id: 'post-me-notes',
    authorId: ME_ID,
    caption: 'Handwritten notes on ultrasound and the Doppler effect. Three pages, one evening.',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.ultrasound,
        alt: 'Handwritten notes on ultrasound and the Doppler effect',
      },
    ],
    aspect: '4:5',
    audience: 'exam',
    ago: '3 days ago',
    likeCount: 19,
    likedById: 'chidi-okafor',
    commentCount: 4,
    shareCount: 1,
    comments: [comment('c1', 'chidi-okafor', 'Great minds. Mine look almost the same.', '3d', 2)],
    exams: ['Final FRCA'],
  },
];

export const FEED_REELS: readonly FeedReel[] = [
  {
    id: 'reel-chidi',
    authorId: 'chidi-okafor',
    poster: PHOTOS.ultrasound,
    alt: 'Chidi Okafor walking through his ultrasound physics notes',
    caption: 'Ultrasound physics in 60 seconds: the three numbers I always forget.',
    duration: '0:58',
    likeCount: 86,
    commentCount: 12,
    shareCount: 9,
    ago: '2 hours ago',
    isNew: true,
    comments: [
      comment('c1', 'sarah-kelly', 'Watching this every morning until the exam.', '2h', 4),
      comment('c2', 'rahul-patel', 'The Doppler bit finally makes sense.', '1h', 2),
    ],
  },
  {
    id: 'reel-sarah',
    authorId: 'sarah-kelly',
    poster: PHOTOS.cardiacOutput,
    alt: 'Sarah Kelly explaining a cardiac output graph on a tablet',
    caption: 'Cardiac output during exercise, explained with one graph.',
    duration: '0:47',
    likeCount: 64,
    commentCount: 7,
    shareCount: 4,
    ago: '5 hours ago',
    isNew: true,
    comments: [comment('c1', 'ben-turner', 'So clear. Thank you, Sarah.', '4h', 3)],
  },
  {
    id: 'reel-rahul',
    authorId: 'rahul-patel',
    poster: PHOTOS.studyTable,
    alt: 'Rahul Patel and partners swapping flashcards',
    caption: 'How we swap flashcard decks every 20 minutes.',
    duration: '0:35',
    likeCount: 41,
    commentCount: 5,
    shareCount: 2,
    ago: '7 hours ago',
    isNew: true,
    comments: [comment('c1', 'chidi-okafor', 'Stealing this for our next session.', '6h', 1)],
  },
  {
    id: 'reel-ben',
    authorId: 'ben-turner',
    poster: PHOTOS.heart,
    alt: 'Ben Turner drawing the heart on a whiteboard',
    caption: 'Drawing the heart from memory, five minutes on the clock.',
    duration: '1:04',
    likeCount: 57,
    commentCount: 9,
    shareCount: 6,
    ago: '9 hours ago',
    isNew: true,
    comments: [comment('c1', 'aisha-mohammed', 'Your whiteboard skills are unreal.', '8h', 2)],
  },
  {
    id: 'reel-grace',
    authorId: 'oliver-bennett',
    poster: PHOTOS.oralPractice,
    alt: 'Grace Eze celebrating after a practice oral',
    caption: 'First practice oral done. Nervous, but it went well.',
    duration: '0:29',
    likeCount: 23,
    commentCount: 4,
    shareCount: 1,
    ago: '1 day ago',
    isNew: false,
    comments: [],
  },
  {
    id: 'reel-tom',
    authorId: 'tom-walker',
    poster: PHOTOS.diabetes,
    alt: 'Tom Walker holding up a revision card',
    caption: 'One card a day: type 2 diabetes in the pre-operative assessment.',
    duration: '0:42',
    likeCount: 34,
    commentCount: 3,
    shareCount: 2,
    ago: '1 day ago',
    isNew: false,
    comments: [],
  },
];

/** Reels from people who are not your partners (the Reels page "For you" list). */
export const DISCOVER_REELS: readonly FeedReel[] = [
  {
    id: 'reel-priya',
    authorId: 'priya-shah',
    poster: PHOTOS.diabetes,
    alt: 'Priya Shah holding up a revision card on diabetes',
    caption: 'Three ways I remember the oxygen cascade. Save this one for your viva.',
    duration: '0:42',
    likeCount: 128,
    commentCount: 14,
    shareCount: 6,
    ago: '3 hours ago',
    isNew: true,
    comments: [
      comment('c1', 'sarah-kelly', 'The cascade trick is so useful, thank you.', '2h', 12),
      comment('c2', 'rahul-patel', 'Saving this for the viva next month.', '1h', 5),
    ],
  },
  {
    id: 'reel-marcus',
    authorId: 'marcus-green',
    poster: PHOTOS.cardiacOutput,
    alt: 'Marcus Green at his desk with a tablet',
    caption: 'How I revised for the AWS Solutions Architect exam in eight weeks.',
    duration: '0:55',
    likeCount: 211,
    commentCount: 32,
    shareCount: 18,
    ago: '5 hours ago',
    isNew: true,
    comments: [comment('c1', 'oliver-bennett', 'Eight weeks is impressive.', '4h', 3)],
  },
];

/** Suggested for you: from your study partners' circles, then from all of StudiPod. */
export const SUGGESTED_FROM_PARTNERS: readonly string[] = [
  'ifeoma-nwosu',
  'tunde-bakare',
  'aisha-mohammed',
  'kemi-adeyemi',
];
export const SUGGESTED_FROM_EVERYONE: readonly string[] = [
  'marcus-green',
  'priya-shah',
  'hannah-wright',
  'oliver-bennett',
  'fatima-bello',
  'james-carter',
];

/** Profile collections (shown under a profile's header). */
export const FEED_COLLECTIONS: readonly FeedCollection[] = [
  {
    id: 'physics',
    kind: 'subject',
    title: 'Physics',
    cover: PHOTOS.ultrasound,
    postIds: ['post-chidi-ultrasound'],
  },
  { id: 'reels', kind: 'reels', title: 'Reels', cover: PHOTOS.heart, postIds: ['post-ben-heart'] },
  {
    id: 'wins',
    kind: 'wins',
    title: 'Wins',
    cover: PHOTOS.oralPractice,
    postIds: ['post-tom-oral'],
  },
];

/** Your exams, for "Share a photo or video with … candidates" and the exam picker. */
export const MY_EXAMS: readonly string[] = [
  'Final FRCA',
  'Primary FRCA',
  'AWS Solutions Architect',
];

/** Every post a profile can show: the Feed's posts plus your own. */
export function postsBy(authorId: string): readonly FeedPost[] {
  return [...MY_POSTS, ...FEED_POSTS, ...PROFILE_POSTS].filter(
    (post) => post.authorId === authorId,
  );
}

export function findPost(id: string): FeedPost | undefined {
  return (
    useFeedCache.getState().posts[id] ??
    [...MY_POSTS, ...FEED_POSTS, ...PROFILE_POSTS].find((post) => post.id === id)
  );
}

/** Your own reel: first in Partner reels, as "Your reel". */
export const MY_REELS: readonly FeedReel[] = [
  {
    id: 'reel-me',
    authorId: ME_ID,
    poster: PHOTOS.oralPractice,
    alt: 'Daniel Ubani and a partner celebrating after a practice oral',
    caption: 'Last practice oral before the exam. Thank you to everyone who quizzed me.',
    duration: '0:38',
    likeCount: 19,
    commentCount: 2,
    shareCount: 1,
    ago: '25 November',
    isNew: false,
    comments: [
      comment('c1', 'chidi-okafor', 'You are so ready for this.', '3w', 2),
      comment('c2', 'sarah-kelly', 'Well done, Daniel. Same time next week?', '3w', 1),
    ],
  },
];

/** More reels from partners who shared several; they play one after another. */
export const PARTNER_REEL_EXTRAS: readonly FeedReel[] = [
  {
    id: 'reel-chidi-doppler',
    authorId: 'chidi-okafor',
    poster: PHOTOS.diabetes,
    alt: 'Chidi Okafor holding up revision cards on diabetes and hypertension',
    caption: 'Doppler in 40 seconds. The one diagram that finally made it click for me.',
    duration: '0:40',
    likeCount: 52,
    commentCount: 3,
    shareCount: 4,
    ago: '2 hours ago',
    isNew: true,
    comments: [
      comment('c1', 'rahul-patel', 'Forty seconds well spent.', '1h', 2),
      comment('c2', 'ben-turner', 'That diagram is the one. Thank you.', '40m', 1),
    ],
  },
  {
    id: 'reel-chidi-oral',
    authorId: 'chidi-okafor',
    poster: PHOTOS.oralPractice,
    alt: 'Chidi Okafor and a partner high-fiving after an oral exam practice',
    caption:
      'My one page summary of ultrasound physics for the oral. Tell me if I missed anything.',
    duration: '0:45',
    likeCount: 24,
    commentCount: 8,
    shareCount: 3,
    ago: '2 hours ago',
    isNew: true,
    comments: [
      comment('c1', 'sarah-kelly', 'This Doppler page is exactly what I needed tonight.', '1h', 7),
      comment('c2', 'rahul-patel', 'Could you do one on the Bernoulli equation next?', '48m', 4),
      comment('c3', 'ifeoma-nwosu', 'Clear and short. Thank you, Chidi.', '25m', 3),
      comment('c4', 'tunde-bakare', 'Saving this for the physics viva.', '9m', 1),
    ],
  },
  {
    id: 'reel-sarah-physics',
    authorId: 'sarah-kelly',
    poster: PHOTOS.ultrasound,
    alt: 'Sarah Kelly’s handwritten page on ultrasound physics and the Doppler equation',
    caption: 'My physics page for tonight’s session. Who wants to quiz me?',
    duration: '0:36',
    likeCount: 31,
    commentCount: 6,
    shareCount: 2,
    ago: '5 hours ago',
    isNew: true,
    comments: [
      comment('c1', 'chidi-okafor', 'I’m in. Shall we start with ultrasound at 7?', '40m', 5),
      comment('c2', 'rahul-patel', 'Count me in too. I need the practice.', '30m', 3),
      comment('c3', 'ben-turner', 'Great page. The Doppler section is really clear.', '18m', 2),
      comment('c4', 'ifeoma-nwosu', 'Saving this for tomorrow.', '5m', 1),
    ],
  },
  {
    id: 'reel-rahul-pharm',
    authorId: 'rahul-patel',
    poster: PHOTOS.studyTable,
    alt: 'Rahul Patel and partners studying pharmacology tables around a library table',
    caption: 'Group revision on the pharmacology tables. Join us on Thursday evening.',
    duration: '0:50',
    likeCount: 27,
    commentCount: 2,
    shareCount: 1,
    ago: '6 hours ago',
    isNew: true,
    comments: [comment('c1', 'sarah-kelly', 'I’ll be there on Thursday.', '5h', 2)],
  },
  {
    id: 'reel-ben-cardiac',
    authorId: 'ben-turner',
    poster: PHOTOS.heart,
    alt: 'Ben Turner walking through the cardiac cycle on a whiteboard diagram of the heart',
    caption: 'A two minute walk through of the cardiac cycle on the whiteboard.',
    duration: '1:58',
    likeCount: 44,
    commentCount: 3,
    shareCount: 3,
    ago: 'an hour ago',
    isNew: true,
    comments: [
      comment('c1', 'chidi-okafor', 'Best explanation of the cycle I have seen.', '45m', 3),
    ],
  },
];

/** More comments on reels than the reels above carry (the Reels comments panel). */
export const REEL_MORE_COMMENTS: Readonly<Record<string, readonly FeedComment[]>> = {
  'reel-priya': [
    comment(
      'c3',
      'ben-turner',
      'Could you do one on the oxygen dissociation curve next?',
      '45m',
      3,
    ),
    comment('c4', 'ifeoma-nwosu', 'Clear and quick. More like this, please.', '20m', 1),
  ],
  'reel-marcus': [
    comment(
      'c2',
      'kemi-adeyemi',
      'Congratulations, Marcus! Which practice tests did you use?',
      '1h',
      9,
    ),
    comment('c3', 'priya-shah', 'Brilliant result. Thank you for sharing what worked.', '32m', 4),
    comment('c4', 'james-carter', 'Saving this for my revision plan.', '10m', 1),
  ],
};

/**
 * Older posts that fill each profile's grid (design 20B · Feed, 10 · Profile). Not in the
 * feed itself; a profile shows up to nine of them after the person's feed posts. Grace Eze
 * has none (the "No posts yet" profile).
 */
type ProfilePostTemplate = Pick<FeedPost, 'caption' | 'media' | 'aspect'>;

const PROFILE_POST_TEMPLATES: readonly ProfilePostTemplate[] = [
  {
    caption: 'Tonight’s one-page summary. Everything I need for the oral, and nothing I don’t.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.ultrasound,
        alt: 'A handwritten one-page summary of ultrasound physics',
      },
      {
        id: 'm2',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet showing a graph of cardiac output during exercise',
      },
    ],
  },
  {
    caption: 'One graph, explained out loud until it made sense.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet showing a graph of cardiac output during exercise',
      },
    ],
  },
  {
    caption: 'Practice session done. Thank you to everyone who quizzed me this week.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.oralPractice,
        alt: 'Two doctors high-fiving after a practice session',
      },
    ],
  },
  {
    caption: 'One card a day, read out loud before breakfast.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'video',
        poster: PHOTOS.diabetes,
        alt: 'Holding up a revision card on diabetes and hypertension',
        duration: '0:39',
        isReel: true,
      },
    ],
  },
  {
    caption: 'Flashcards with partners. We swap decks every twenty minutes.',
    aspect: '16:9',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.studyTable,
        alt: 'Candidates studying with flashcards around a library table',
      },
    ],
  },
  {
    caption: 'Drawn from memory, then checked. Then drawn again.',
    aspect: '1:1',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.heart,
        alt: 'A whiteboard diagram of the heart with its chambers labelled',
      },
    ],
  },
  {
    caption: 'Two pages from this morning, before work.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.cardiacOutput,
        alt: 'A tablet showing a graph next to an open notebook',
      },
      {
        id: 'm2',
        kind: 'photo',
        src: PHOTOS.studyTable,
        alt: 'Revision cards spread across a library table',
      },
    ],
  },
  {
    caption: 'Same notes, third time through. It finally sticks.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'photo',
        src: PHOTOS.ultrasound,
        alt: 'Handwritten revision notes with formulas highlighted',
      },
    ],
  },
  {
    caption: 'Walking through the diagram in under two minutes.',
    aspect: '4:5',
    media: [
      {
        id: 'm1',
        kind: 'video',
        poster: PHOTOS.heart,
        alt: 'Explaining a whiteboard diagram of the heart',
        duration: '1:52',
        isReel: true,
      },
    ],
  },
];

const PROFILE_POST_AGES = [
  '2 days ago',
  '4 days ago',
  '1 week ago',
  '1 week ago',
  '2 weeks ago',
  '2 weeks ago',
  '3 weeks ago',
  '1 month ago',
  '1 month ago',
];

/** Older posts written by hand rather than from the templates, so search has real matches. */
const PROFILE_POST_CAPTIONS: Readonly<Record<string, string>> = {
  'post-chidi-okafor-1':
    'Five pharmacology drugs I always mix up, and the one line that fixed each. Propofol, thiopentone, ketamine, etomidate and remifentanil.',
  'post-ifeoma-nwosu-1':
    'How are you revising pharmacology doses without it turning into a giant list? I keep forgetting the infusion rates.',
  'post-kemi-adeyemi-1':
    'Pharmacology calculations before work: infusion rates, then loading doses.',
  'post-joseph-adeyemi-1':
    'This week’s pharmacology notes: loading doses and the maths behind them.',
};

/** At most nine older posts per person, fewer when they have posted less. */
const PROFILE_GRID_SIZE = 9;

export const PROFILE_POSTS: readonly FeedPost[] = FEED_PEOPLE.flatMap((author, personIndex) => {
  const count = Math.min(author.postCount, PROFILE_GRID_SIZE);
  return Array.from({ length: count }, (_, index): FeedPost => {
    const template = PROFILE_POST_TEMPLATES[(index + personIndex) % PROFILE_POST_TEMPLATES.length]!;
    return {
      ...template,
      caption: PROFILE_POST_CAPTIONS[`post-${author.id}-${index + 1}`] ?? template.caption,
      id: `post-${author.id}-${index + 1}`,
      authorId: author.id,
      audience: index % 3 === 2 ? 'everyone' : 'exam',
      ago: PROFILE_POST_AGES[index] ?? '1 month ago',
      likeCount: 12 + ((personIndex * 7 + index * 5) % 40),
      likedById: author.id === 'sarah-kelly' ? 'chidi-okafor' : 'sarah-kelly',
      commentCount: (personIndex + index * 3) % 9,
      shareCount: index % 4,
      comments: [],
    };
  });
});

/**
 * Puts the test people, posts and reels in the Feed's cache, where the app looks things up
 * (the app itself only ever fills it from the API). Call in `beforeEach`.
 */
export function seedSampleFeed(): void {
  const cache = useFeedCache.getState();
  cache.clear();
  cache.remember({
    people: FEED_PEOPLE,
    posts: [...FEED_POSTS, ...MY_POSTS, ...PROFILE_POSTS],
    reels: [...FEED_REELS, ...DISCOVER_REELS, ...MY_REELS, ...PARTNER_REEL_EXTRAS],
  });
}
