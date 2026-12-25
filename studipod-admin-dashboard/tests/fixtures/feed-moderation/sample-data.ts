import { REPORT_DUE_HOURS, addHours, atDay } from '@/features/feed-moderation/lib/time';
import type {
  AccessItem,
  ActivityEntry,
  CommentItem,
  ContentItem,
  ContentKind,
  FeedHistoryEntry,
  FeedModeration,
  FeedReport,
  FeedState,
  PhotoItem,
  PostCategory,
} from '@/features/feed-moderation/api/contract';
import { sampleCollectionActivity, sampleCollections } from './sample-collections';
import { person } from '@tests/fixtures/feed-moderation/sample-people';
import { sampleStories, sampleStoryActivity } from '@tests/fixtures/feed-moderation/sample-stories';

/**
 * Sample feed for mock mode and tests. Times are relative to when the page
 * loads, so "Today" always means today.
 */

type When = [dayOffset: number, clock: string];
type ReportSeed = { reason: string; first: When; notes: ReadonlyArray<string> };

function report(seed: ReportSeed | undefined, base: Date): FeedReport | null {
  if (!seed) return null;
  const firstAt = atDay(seed.first[0], seed.first[1], base);
  return {
    reason: seed.reason,
    firstAt,
    dueAt: addHours(firstAt, REPORT_DUE_HOURS),
    notes: [...seed.notes],
  };
}

function moderation(
  by: string | undefined,
  when: When | undefined,
  reason: string | undefined,
  base: Date,
): FeedModeration | null {
  if (!by || !when || !reason) return null;
  return { by, at: atDay(when[0], when[1], base), reason };
}

/** What happened to an item so far, oldest first. */
function seedHistory(
  postedAt: string,
  noun: string,
  reports: number,
  itemReport: FeedReport | null,
  status: string,
  mod: FeedModeration | null,
): FeedHistoryEntry[] {
  const entries: FeedHistoryEntry[] = [
    {
      at: postedAt,
      title: `${noun} shared`,
      detail: 'Went live in the feed.',
    },
  ];
  if (itemReport && reports > 0) {
    entries.push({
      at: itemReport.firstAt,
      title: reports === 1 ? 'Reported by 1 person' : `Reported by ${reports} people`,
      detail: itemReport.reason,
    });
  }
  if (mod) {
    entries.push({
      at: mod.at,
      title: `${status === 'hidden' ? 'Hidden' : 'Removed'} by ${mod.by}`,
      detail: mod.reason,
    });
  }
  return entries;
}

type ContentSeed = {
  number: string;
  author: string;
  text: string;
  category?: PostCategory;
  photos?: number;
  duration?: string;
  sharedWith?: string;
  posted: When;
  status: ContentItem['status'];
  reports?: number;
  report?: ReportSeed;
  by?: string;
  at?: When;
  reason?: string;
};

const EVERYONE = 'Everyone';

const POSTS: ReadonlyArray<ContentSeed> = [
  {
    number: 'POST-3121',
    author: 'Ifeoma Nwosu',
    text: 'Here are the exact SOE questions from this morning’s sitting, as close to word for word as I can remember…',
    category: 'Question',
    posted: [0, '09:12'],
    status: 'reported',
    reports: 3,
    report: {
      reason: 'Sharing questions from a live exam',
      first: [0, '09:40'],
      notes: [
        'These are the real questions from this morning’s sitting.',
        'People sitting this afternoon can read these.',
        'Same questions as my exam today, word for word.',
      ],
    },
  },
  {
    number: 'POST-3120',
    author: 'Hannah Lee',
    text: 'Sharing my flashcards for pharmacology, made them over the last month and they really helped.',
    category: 'Notes',
    photos: 1,
    sharedWith: EVERYONE,
    posted: [0, '07:58'],
    status: 'live',
  },
  {
    number: 'POST-3119',
    author: 'Chidi Okafor',
    text: 'My one-page summary of ultrasound physics, everything I wish I had known three months ago.',
    category: 'Notes',
    photos: 3,
    posted: [0, '08:40'],
    status: 'live',
  },
  {
    number: 'POST-3118',
    author: 'Tunde Bakare',
    text: 'Hi everyone, I’m new here, sitting in March. Any tips for the first month of revision?',
    category: 'Question',
    posted: [0, '06:50'],
    status: 'live',
  },
  {
    number: 'POST-3117',
    author: 'Oluwaseun Bello',
    text: 'Anyone selling last year’s question bank? Message me, I can pay well.',
    category: 'Tip',
    posted: [0, '08:05'],
    status: 'hidden',
    reports: 1,
    report: {
      reason: 'Selling study materials',
      first: [0, '08:30'],
      notes: ['Trying to buy and sell question banks.'],
    },
    by: 'Tobi Okonkwo',
    at: [0, '10:20'],
    reason: 'Selling study materials',
  },
  {
    number: 'POST-3115',
    author: 'James Mitchell',
    text: 'Group chat for September sitters, link in my bio, come and join us there.',
    category: 'Tip',
    posted: [0, '07:30'],
    status: 'hidden',
    by: 'Daniel Ubani',
    at: [0, '08:55'],
    reason: 'Sending people off StudiPod',
  },
  {
    number: 'POST-3110',
    author: 'Oliver Bennett',
    text: 'My study plan for the next 8 weeks',
    category: 'Notes',
    photos: 1,
    sharedWith: EVERYONE,
    posted: [-1, '23:10'],
    status: 'live',
  },
  {
    number: 'POST-3106',
    author: 'Tom Walker',
    text: 'Honestly the examiners this year were useless, one of them could barely stay awake.',
    category: 'Question',
    posted: [-1, '20:10'],
    status: 'hidden',
    by: 'Tobi Okonkwo',
    at: [-1, '21:40'],
    reason: 'Rude about named examiners',
  },
  {
    number: 'POST-3104',
    author: 'Marcus Green',
    text: 'Passed the AWS Solutions Architect exam this morning! Thank you to everyone who helped.',
    category: 'Win',
    photos: 1,
    sharedWith: EVERYONE,
    posted: [-1, '19:05'],
    status: 'live',
  },
  {
    number: 'POST-3096',
    author: 'Kevin Shaw',
    text: 'DM me for paid mock oral bookings, half price this week only.',
    category: 'Tip',
    sharedWith: EVERYONE,
    posted: [-1, '17:30'],
    status: 'hidden',
    reports: 5,
    report: {
      reason: 'Advertising paid services',
      first: [-1, '17:45'],
      notes: ['Selling mock orals to everyone in the feed.', 'Advert, not a post.'],
    },
    by: 'Grace Adeyemi',
    at: [-1, '18:20'],
    reason: 'Advertising paid mock orals',
  },
  {
    number: 'POST-3094',
    author: 'Musa Ibrahim',
    text: 'Selling my account with all the saved notes, message me with an offer.',
    category: 'Tip',
    posted: [-1, '16:45'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-1, '18:20'],
    reason: 'Selling an account',
  },
  {
    number: 'POST-3092',
    author: 'Rahul Patel',
    text: 'Screenshot of my friend’s results, look at this score, unbelievable.',
    category: 'Win',
    photos: 1,
    posted: [-1, '14:30'],
    status: 'hidden',
    by: 'Grace Adeyemi',
    at: [-1, '16:12'],
    reason: 'Shares someone else’s results',
  },
  {
    number: 'POST-3090',
    author: 'Ethan Price',
    text: 'Click here to get Plus for free, works for everyone, limited time.',
    category: 'Tip',
    posted: [-1, '09:30'],
    status: 'removed',
    reports: 2,
    report: { reason: 'Suspicious link', first: [-1, '09:50'], notes: ['Link looks like a scam.'] },
    by: 'Grace Adeyemi',
    at: [-1, '11:02'],
    reason: 'Suspicious link',
  },
  {
    number: 'POST-3088',
    author: 'Sarah Kelly',
    text: 'Question for anyone sitting in September: how many hours a day are you revising?',
    category: 'Question',
    posted: [-2, '21:10'],
    status: 'live',
  },
  {
    number: 'POST-3087',
    author: 'Ben Turner',
    text: 'Cheap tutoring, first session free, message me for my rates.',
    category: 'Tip',
    posted: [-2, '17:40'],
    status: 'hidden',
    by: 'Grace Adeyemi',
    at: [-2, '19:03'],
    reason: 'Advertising paid services',
  },
  {
    number: 'POST-3086',
    author: 'Kwame Mensah',
    text: 'First post here! Notes from my first week of revision, hope they help someone.',
    category: 'Notes',
    photos: 2,
    posted: [-2, '18:02'],
    status: 'live',
  },
  {
    number: 'POST-3083',
    author: 'Chloe Adams',
    text: 'Photo of the exam hall seating plan with names, find your seat early.',
    category: 'Notes',
    photos: 1,
    posted: [-2, '14:10'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-2, '15:44'],
    reason: 'Shows other people’s details',
  },
  {
    number: 'POST-3080',
    author: 'Priya Shah',
    text: 'For the calculations paper, do you practise with a calculator or by hand first?',
    category: 'Question',
    sharedWith: EVERYONE,
    posted: [-2, '11:45'],
    status: 'live',
  },
  {
    number: 'POST-3079',
    author: 'Hannah Wright',
    text: 'Can someone do my practice paper for me? I’ll send it over tonight.',
    category: 'Question',
    posted: [-2, '09:15'],
    status: 'hidden',
    by: 'Tobi Okonkwo',
    at: [-2, '10:27'],
    reason: 'Asking others to cheat',
  },
  {
    number: 'POST-3078',
    author: 'Samira Khan',
    text: 'You lot are pathetic if you need help with this, it’s the easiest paper there is.',
    category: 'Question',
    posted: [-2, '08:30'],
    status: 'removed',
    reports: 3,
    report: {
      reason: 'Rude or upsetting',
      first: [-2, '08:41'],
      notes: ['Putting people down for asking.', 'Really unkind.'],
    },
    by: 'Tobi Okonkwo',
    at: [-2, '09:12'],
    reason: 'Bullying',
  },
  {
    number: 'POST-3071',
    author: 'Alex Morgan',
    text: 'Exam paper leak, full answers in the link, get them before they’re gone.',
    category: 'Tip',
    photos: 1,
    sharedWith: EVERYONE,
    posted: [-3, '22:15'],
    status: 'removed',
    reports: 8,
    report: {
      reason: 'Leaked exam content',
      first: [-3, '22:30'],
      notes: ['These are this sitting’s answers.', 'Leaked paper.'],
    },
    by: 'Daniel Ubani',
    at: [0, '07:58'],
    reason: 'Leaked exam content',
  },
  {
    number: 'POST-3068',
    author: 'Joseph Adeyemi',
    text: 'Posting the same notes again so more people see them, please share.',
    category: 'Notes',
    photos: 4,
    posted: [-3, '17:20'],
    status: 'hidden',
    by: 'Daniel Ubani',
    at: [-3, '18:50'],
    reason: 'Same post shared three times',
  },
  {
    number: 'POST-3066',
    author: 'Lucy Hammond',
    text: 'Live answers during the exam, follow me and keep your phone on silent.',
    category: 'Tip',
    posted: [-3, '09:50'],
    status: 'removed',
    reports: 4,
    report: {
      reason: 'Cheating during an exam',
      first: [-3, '10:05'],
      notes: ['Offering answers while the exam is on.'],
    },
    by: 'Grace Adeyemi',
    at: [-3, '13:30'],
    reason: 'Cheating during an exam',
  },
  {
    number: 'POST-3061',
    author: 'Aisha Mohammed',
    text: 'Who else failed? This exam is rigged anyway, no point trying.',
    category: 'Question',
    posted: [-4, '21:05'],
    status: 'hidden',
    by: 'Tobi Okonkwo',
    at: [-4, '22:31'],
    reason: 'Upsetting language',
  },
  {
    number: 'POST-3058',
    author: 'Victor Ade',
    text: 'Buy past papers here, bank transfer only, message me for the list.',
    category: 'Tip',
    photos: 2,
    posted: [-4, '18:40'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-4, '20:05'],
    reason: 'Selling study materials',
  },
  {
    number: 'POST-3052',
    author: 'James Carter',
    text: 'My colleague’s login works, anyone want it? Saves you paying for Plus.',
    category: 'Question',
    posted: [-5, '16:20'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-5, '17:48'],
    reason: 'Sharing a login',
  },
];

const REELS: ReadonlyArray<ContentSeed> = [
  {
    number: 'REEL-2212',
    author: 'Grace Eze',
    text: 'My first reel, notes from week one',
    duration: '0:25',
    posted: [0, '07:30'],
    status: 'live',
  },
  {
    number: 'REEL-2210',
    author: 'Priya Shah',
    text: 'How I remember the cranial nerves in 30 seconds',
    duration: '0:30',
    sharedWith: EVERYONE,
    posted: [0, '09:40'],
    status: 'live',
  },
  {
    number: 'REEL-2207',
    author: 'Kevin Shaw',
    text: 'Watch me answer this oral exam question live, it came up in this morning’s sitting.',
    duration: '0:58',
    posted: [0, '08:15'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Sharing questions from a live exam',
      first: [0, '08:20'],
      notes: [
        'This is a real question from today’s oral exam.',
        'He says it came up this morning.',
      ],
    },
  },
  {
    number: 'REEL-2199',
    author: 'Marcus Green',
    text: 'Day 30 of revision, what my desk looks like',
    duration: '0:21',
    sharedWith: EVERYONE,
    posted: [-1, '20:02'],
    status: 'live',
  },
  {
    number: 'REEL-2195',
    author: 'Chidi Okafor',
    text: 'Quick drug calculation trick for the paper',
    duration: '0:45',
    posted: [-1, '13:37'],
    status: 'live',
  },
  {
    number: 'REEL-2190',
    author: 'Tom Walker',
    text: 'Rating every examiner I had today, from worst to best.',
    duration: '0:35',
    posted: [0, '07:50'],
    status: 'hidden',
    by: 'Tobi Okonkwo',
    at: [0, '09:05'],
    reason: 'Rude about named examiners',
  },
  {
    number: 'REEL-2188',
    author: 'Fatima Bello',
    text: 'First reel! Meet my study partner',
    duration: '0:18',
    posted: [-2, '19:22'],
    status: 'live',
  },
  {
    number: 'REEL-2184',
    author: 'Rahul Patel',
    text: 'Duet with my friend’s results reel',
    duration: '0:15',
    posted: [-1, '17:00'],
    status: 'hidden',
    by: 'Grace Adeyemi',
    at: [-1, '18:40'],
    reason: 'Shares someone else’s results',
  },
  {
    number: 'REEL-2180',
    author: 'Oliver Bennett',
    text: 'Recording of the exam room before it started, everyone looks so nervous.',
    duration: '0:12',
    sharedWith: EVERYONE,
    posted: [-2, '08:05'],
    status: 'reported',
    reports: 3,
    report: {
      reason: 'Shows people without asking',
      first: [-2, '08:30'],
      notes: ['I’m in this video and didn’t agree to it.', 'Filmed us without asking.'],
    },
  },
  {
    number: 'REEL-2176',
    author: 'Ben Turner',
    text: 'Follow my other account for answers',
    duration: '0:09',
    posted: [-2, '10:30'],
    status: 'hidden',
    by: 'Daniel Ubani',
    at: [-2, '12:00'],
    reason: 'Sending people off StudiPod',
  },
  {
    number: 'REEL-2172',
    author: 'Sarah Kelly',
    text: 'Three mistakes I made in my first mock',
    duration: '0:52',
    posted: [-3, '17:44'],
    status: 'live',
  },
  {
    number: 'REEL-2168',
    author: 'Joseph Adeyemi',
    text: 'Loud music study timer, three hours',
    duration: '0:59',
    posted: [-3, '08:00'],
    status: 'hidden',
    by: 'Tobi Okonkwo',
    at: [-3, '09:15'],
    reason: 'Music the author doesn’t own',
  },
  {
    number: 'REEL-2165',
    author: 'Musa Ibrahim',
    text: 'Leaked answers, pause on each frame to read them.',
    duration: '0:26',
    sharedWith: EVERYONE,
    posted: [-3, '22:40'],
    status: 'reported',
    reports: 5,
    report: {
      reason: 'Leaked exam content',
      first: [-3, '22:52'],
      notes: ['These are answers to the real paper.', 'Leaked answers.'],
    },
  },
  {
    number: 'REEL-2160',
    author: 'Victor Ade',
    text: 'Join my paid revision course, link below, spaces are limited.',
    duration: '0:40',
    sharedWith: EVERYONE,
    posted: [-4, '11:10'],
    status: 'removed',
    reports: 4,
    report: {
      reason: 'Advertising paid services',
      first: [-4, '11:30'],
      notes: ['Advert for a paid course.'],
    },
    by: 'Tobi Okonkwo',
    at: [-2, '14:20'],
    reason: 'Advertising paid services',
  },
  {
    number: 'REEL-2147',
    author: 'Lucy Hammond',
    text: 'Filming the question paper after the exam',
    duration: '0:20',
    posted: [-2, '13:00'],
    status: 'removed',
    by: 'Grace Adeyemi',
    at: [-2, '16:02'],
    reason: 'Leaked exam content',
  },
  {
    number: 'REEL-2139',
    author: 'Ethan Price',
    text: 'Free Plus codes, comment your email',
    duration: '0:14',
    posted: [-5, '09:00'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-5, '10:48'],
    reason: 'Asking for personal details',
  },
  {
    number: 'REEL-2131',
    author: 'Samira Khan',
    text: 'Pranking my study partner on a call',
    duration: '0:33',
    posted: [-6, '19:00'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-6, '21:30'],
    reason: 'Filmed someone without asking',
  },
];

function content(kind: ContentKind, seed: ContentSeed, base: Date): ContentItem {
  const author = person(seed.author);
  const postedAt = atDay(seed.posted[0], seed.posted[1], base);
  const itemReport = report(seed.report, base);
  const mod = moderation(seed.by, seed.at, seed.reason, base);
  const reports = seed.reports ?? 0;
  return {
    id: seed.number.toLowerCase(),
    kind,
    number: seed.number,
    text: seed.text,
    category: kind === 'post' ? (seed.category ?? 'Question') : null,
    photoCount: seed.photos ?? 0,
    duration: kind === 'reel' ? (seed.duration ?? '0:30') : null,
    author,
    sharedWith: seed.sharedWith ?? author.exam,
    postedAt,
    reports,
    report: itemReport,
    status: seed.status,
    moderation: mod,
    commentsOff: false,
    // The sample has no files: the review page shows its placeholder.
    media: [],
    video: null,
    decision: null,
    history: seedHistory(
      postedAt,
      kind === 'post' ? 'Post' : 'Reel',
      reports,
      itemReport,
      seed.status,
      mod,
    ),
  };
}

type CommentSeed = {
  number: string;
  author: string;
  text: string;
  on: string;
  onKind: ContentKind;
  posted: When;
  status: CommentItem['status'];
  reports?: number;
  report?: ReportSeed;
  by?: string;
  at?: When;
  reason?: string;
};

const COMMENTS: ReadonlyArray<CommentSeed> = [
  {
    number: 'COMMENT-8850',
    author: 'Grace Eze',
    text: 'Brilliant summary, this saved me hours',
    on: 'Chidi Okafor',
    onKind: 'post',
    posted: [0, '09:20'],
    status: 'live',
  },
  {
    number: 'COMMENT-8841',
    author: 'Tom Walker',
    text: 'You clearly have no idea what you’re talking about, delete this.',
    on: 'Priya Shah',
    onKind: 'reel',
    posted: [0, '08:44'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Rude or upsetting',
      first: [0, '08:51'],
      notes: ['He does this on every reel I post.', 'Same person, same kind of comment.'],
    },
  },
  {
    number: 'COMMENT-8829',
    author: 'Musa Ibrahim',
    text: 'Does anyone have the answers for tomorrow’s paper?',
    on: 'Sarah Kelly',
    onKind: 'post',
    posted: [-1, '22:10'],
    status: 'reported',
    reports: 3,
    report: {
      reason: 'Asking for exam answers',
      first: [-1, '22:25'],
      notes: ['Asking for the answers before the exam.'],
    },
  },
  {
    number: 'COMMENT-8822',
    author: 'Hannah Wright',
    text: 'Congratulations! What did you use for revision?',
    on: 'Marcus Green',
    onKind: 'post',
    posted: [-1, '19:55'],
    status: 'live',
  },
  {
    number: 'COMMENT-8790',
    author: 'Victor Ade',
    text: 'Message me for cheap mock papers, best prices around.',
    on: 'Kevin Shaw',
    onKind: 'reel',
    posted: [-1, '15:02'],
    status: 'removed',
    reports: 4,
    report: {
      reason: 'Advertising paid services',
      first: [-1, '15:20'],
      notes: ['Selling mock papers in the comments.'],
    },
    by: 'Tobi Okonkwo',
    at: [-1, '16:10'],
    reason: 'Advertising paid services',
  },
  {
    number: 'COMMENT-8772',
    author: 'James Carter',
    text: 'Send me your login and I’ll check your answers',
    on: 'Hannah Wright',
    onKind: 'post',
    posted: [-1, '08:30'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-1, '09:48'],
    reason: 'Asking for a login',
  },
  {
    number: 'COMMENT-8780',
    author: 'Joseph Adeyemi',
    text: 'Same question came up for me in September',
    on: 'Ifeoma Nwosu',
    onKind: 'post',
    posted: [-2, '20:31'],
    status: 'live',
  },
  {
    number: 'COMMENT-8776',
    author: 'Samira Khan',
    text: 'Nobody cares about your results, stop posting',
    on: 'Rahul Patel',
    onKind: 'post',
    posted: [-2, '13:18'],
    status: 'reported',
    reports: 1,
    report: { reason: 'Rude or upsetting', first: [-2, '13:40'], notes: ['Mean for no reason.'] },
  },
  {
    number: 'COMMENT-8741',
    author: 'Samira Khan',
    text: 'Shut up, nobody asked',
    on: 'Hannah Wright',
    onKind: 'post',
    posted: [-2, '16:50'],
    status: 'removed',
    by: 'Grace Adeyemi',
    at: [-2, '17:22'],
    reason: 'Bullying',
  },
  {
    number: 'COMMENT-8733',
    author: 'Musa Ibrahim',
    text: 'Real exam answers in my bio',
    on: 'Chidi Okafor',
    onKind: 'reel',
    posted: [-2, '07:45'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-2, '08:30'],
    reason: 'Leaked exam content',
  },
  {
    number: 'COMMENT-8760',
    author: 'Aisha Mohammed',
    text: 'Thank you, the drug calculation trick works',
    on: 'Chidi Okafor',
    onKind: 'reel',
    posted: [-3, '18:40'],
    status: 'live',
  },
  {
    number: 'COMMENT-8755',
    author: 'Ethan Price',
    text: 'Here’s my number, text me for the real answers',
    on: 'Grace Eze',
    onKind: 'post',
    posted: [-3, '11:05'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Sharing contact details',
      first: [-3, '11:20'],
      notes: ['Offering answers by text.'],
    },
  },
  {
    number: 'COMMENT-8725',
    author: 'Ben Turner',
    text: 'Here’s her phone number if you want to ask',
    on: 'Sarah Kelly',
    onKind: 'post',
    posted: [-3, '18:40'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-3, '19:12'],
    reason: 'Shares someone else’s details',
  },
  {
    number: 'COMMENT-8718',
    author: 'Ethan Price',
    text: 'Free past paper from the exam board, link here',
    on: 'Priya Shah',
    onKind: 'reel',
    posted: [-3, '09:30'],
    status: 'removed',
    by: 'Grace Adeyemi',
    at: [-3, '10:03'],
    reason: 'Suspicious link',
  },
  {
    number: 'COMMENT-8749',
    author: 'Lucy Hammond',
    text: 'Typical, people like you always fail',
    on: 'Fatima Bello',
    onKind: 'reel',
    posted: [-4, '21:47'],
    status: 'reported',
    reports: 2,
    report: { reason: 'Rude or upsetting', first: [-4, '22:00'], notes: ['Hurtful comment.'] },
  },
  {
    number: 'COMMENT-8744',
    author: 'Chloe Adams',
    text: 'Visit my page for free Plus, limited time',
    on: 'Marcus Green',
    onKind: 'reel',
    posted: [-4, '09:30'],
    status: 'reported',
    reports: 1,
    report: { reason: 'Suspicious link', first: [-4, '09:45'], notes: ['Looks like a scam.'] },
  },
  {
    number: 'COMMENT-8711',
    author: 'Tom Walker',
    text: 'You should give up, you’re too old for this',
    on: 'Joseph Adeyemi',
    onKind: 'post',
    posted: [-4, '20:10'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-4, '20:41'],
    reason: 'Upsetting language',
  },
  {
    number: 'COMMENT-8702',
    author: 'Alex Morgan',
    text: 'I can sit the exam for you, fee negotiable',
    on: 'Hannah Wright',
    onKind: 'post',
    posted: [-5, '13:40'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-5, '14:15'],
    reason: 'Offering to cheat',
  },
];

function comment(seed: CommentSeed, base: Date): CommentItem {
  const postedAt = atDay(seed.posted[0], seed.posted[1], base);
  const itemReport = report(seed.report, base);
  const mod = moderation(seed.by, seed.at, seed.reason, base);
  const reports = seed.reports ?? 0;
  return {
    id: seed.number.toLowerCase(),
    number: seed.number,
    text: seed.text,
    author: person(seed.author),
    onOwner: seed.on,
    onKind: seed.onKind,
    postedAt,
    reports,
    report: itemReport,
    status: seed.status,
    moderation: mod,
    decision: null,
    history: seedHistory(postedAt, 'Comment', reports, itemReport, seed.status, mod),
  };
}

type PhotoSeed = {
  number: string;
  fileName: string;
  author: string;
  postText: string;
  position?: number;
  of?: number;
  description: string | null;
  sizeMb: number;
  sharedWith?: string;
  posted: When;
  status: PhotoItem['status'];
  reports?: number;
  report?: ReportSeed;
  by?: string;
  at?: When;
  reason?: string;
  asked?: When;
};

const PHOTOS: ReadonlyArray<PhotoSeed> = [
  {
    number: 'PHOTO-5541',
    fileName: 'IMG_2041.jpg',
    author: 'Chidi Okafor',
    postText: 'My one-page summary of ultrasound physics…',
    of: 3,
    description: 'Handwritten one-page summary of ultrasound physics',
    sizeMb: 2.1,
    posted: [0, '08:40'],
    status: 'live',
  },
  {
    number: 'PHOTO-5539',
    fileName: 'notes-day3.jpg',
    author: 'Joseph Adeyemi',
    postText: 'Day 3 of cardiology, my notes…',
    of: 4,
    description: null,
    sizeMb: 2.4,
    posted: [0, '07:12'],
    status: 'live',
  },
  {
    number: 'PHOTO-5530',
    fileName: 'exam-room.jpg',
    author: 'Oliver Bennett',
    postText: 'Quiet before the 9am sitting…',
    of: 2,
    description: 'Exam room before the start, everyone waiting at their desks.',
    sizeMb: 2.6,
    sharedWith: EVERYONE,
    posted: [0, '08:58'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Shows people without asking',
      first: [0, '09:04'],
      notes: ['I’m in this photo and didn’t agree to it.', 'You can see people’s faces.'],
    },
  },
  {
    number: 'PHOTO-5535',
    fileName: 'mock-pass.jpg',
    author: 'Marcus Green',
    postText: 'Passed the AWS Solutions Architect…',
    description: 'Certificate with a pass score',
    sizeMb: 0.8,
    sharedWith: EVERYONE,
    posted: [-1, '19:05'],
    status: 'live',
  },
  {
    number: 'PHOTO-5533',
    fileName: 'ward-list.jpg',
    author: 'Tom Walker',
    postText: 'Busy night, here’s my list…',
    description: 'Printed ward list',
    sizeMb: 1.9,
    posted: [-1, '02:10'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Shows patient details',
      first: [-1, '02:25'],
      notes: ['Patient names are readable in this photo.', 'Ward list with names on it.'],
    },
  },
  {
    number: 'PHOTO-5532',
    fileName: 'flashcards.png',
    author: 'Aisha Mohammed',
    postText: 'My pharmacology flashcards, free to use…',
    of: 2,
    description: null,
    sizeMb: 0.9,
    posted: [-1, '21:30'],
    status: 'live',
  },
  {
    number: 'PHOTO-5531',
    fileName: 'timetable.jpg',
    author: 'Hannah Wright',
    postText: 'Revision timetable for the next 6 weeks',
    description: null,
    sizeMb: 1.1,
    posted: [-1, '12:44'],
    status: 'live',
  },
  {
    number: 'PHOTO-5528',
    fileName: 'ward-list-2.jpg',
    author: 'Tom Walker',
    postText: 'Another busy shift, my list…',
    description: 'Printed ward list',
    sizeMb: 2.2,
    posted: [-1, '01:15'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [-1, '02:40'],
    reason: 'Patient names visible',
  },
  {
    number: 'PHOTO-5526',
    fileName: 'results-screenshot.png',
    author: 'Rahul Patel',
    postText: 'Screenshot of my friend’s results…',
    description: 'Screenshot of exam results',
    sizeMb: 0.6,
    posted: [-1, '14:30'],
    status: 'removed',
    by: 'Grace Adeyemi',
    at: [-1, '16:12'],
    reason: 'Shares someone else’s results',
  },
  {
    number: 'PHOTO-5524',
    fileName: 'whiteboard.webp',
    author: 'Kwame Mensah',
    postText: 'First post here! Notes from my first…',
    position: 2,
    of: 2,
    description: null,
    sizeMb: 1.2,
    posted: [-2, '18:02'],
    status: 'live',
    asked: [-1, '11:05'],
  },
  {
    number: 'PHOTO-5522',
    fileName: 'desk.jpg',
    author: 'Rahul Patel',
    postText: 'Day 30, still going',
    description: null,
    sizeMb: 2.0,
    posted: [-2, '20:15'],
    status: 'live',
  },
  {
    number: 'PHOTO-5519',
    fileName: 'seating-plan.jpg',
    author: 'Chloe Adams',
    postText: 'Photo of the exam hall seating plan…',
    description: 'Seating plan with candidate names',
    sizeMb: 1.7,
    posted: [-2, '15:44'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-2, '15:50'],
    reason: 'Shows other people’s details',
  },
  {
    number: 'PHOTO-5512',
    fileName: 'answers-page-1.png',
    author: 'Alex Morgan',
    postText: 'Exam paper leak, full answers…',
    description: null,
    sizeMb: 3.4,
    sharedWith: EVERYONE,
    posted: [-3, '22:15'],
    status: 'removed',
    by: 'Daniel Ubani',
    at: [0, '07:58'],
    reason: 'Leaked exam content',
  },
  {
    number: 'PHOTO-5506',
    fileName: 'lecture-slide.jpg',
    author: 'Fatima Bello',
    postText: 'Slides from today’s course…',
    position: 2,
    of: 3,
    description: 'Lecture slide about renal physiology',
    sizeMb: 1.4,
    posted: [-5, '09:00'],
    status: 'removed',
    by: 'Tobi Okonkwo',
    at: [-5, '10:30'],
    reason: 'Course slides shared without permission',
  },
];

function photo(seed: PhotoSeed, base: Date): PhotoItem {
  const author = person(seed.author);
  const postedAt = atDay(seed.posted[0], seed.posted[1], base);
  const itemReport = report(seed.report, base);
  const mod = moderation(seed.by, seed.at, seed.reason, base);
  const reports = seed.reports ?? 0;
  return {
    id: seed.number.toLowerCase(),
    number: seed.number,
    fileName: seed.fileName,
    postId: null,
    postText: seed.postText,
    position: seed.position ?? 1,
    ofPhotos: seed.of ?? 1,
    author,
    sharedWith: seed.sharedWith ?? author.exam,
    description: seed.description,
    sizeMb: seed.sizeMb,
    postedAt,
    reports,
    report: itemReport,
    status: seed.status,
    moderation: mod,
    descriptionAskedAt: seed.asked ? atDay(seed.asked[0], seed.asked[1], base) : null,
    kind: 'photo',
    url: null,
    posterUrl: null,
    decision: null,
    history: seedHistory(postedAt, 'Photo', reports, itemReport, seed.status, mod),
  };
}

type AccessSeed = {
  person: string;
  status: AccessItem['status'];
  reason: string;
  by: string;
  started: When;
  until: When;
};

const ACCESS: ReadonlyArray<AccessSeed> = [
  {
    person: 'Ifeoma Nwosu',
    status: 'paused',
    reason: 'Shared live exam questions twice',
    by: 'Daniel Ubani',
    started: [-2, '10:05'],
    until: [5, '10:05'],
  },
  {
    person: 'Kevin Shaw',
    status: 'paused',
    reason: 'Advertising paid mock orals',
    by: 'Grace Adeyemi',
    started: [-5, '17:00'],
    until: [2, '17:00'],
  },
  {
    person: 'Alex Morgan',
    status: 'paused',
    reason: 'Shared a leaked exam paper',
    by: 'Daniel Ubani',
    started: [-2, '12:10'],
    until: [28, '12:10'],
  },
  {
    person: 'Tom Walker',
    status: 'ended',
    reason: 'Rude comments on three posts',
    by: 'Tobi Okonkwo',
    started: [-10, '08:45'],
    until: [-3, '08:45'],
  },
  {
    person: 'Musa Ibrahim',
    status: 'restoredEarly',
    reason: 'Asked for live exam answers',
    by: 'Tobi Okonkwo',
    started: [-6, '09:00'],
    until: [-3, '09:00'],
  },
  {
    person: 'Victor Ade',
    status: 'ended',
    reason: 'Advertising paid services',
    by: 'Grace Adeyemi',
    started: [-15, '10:00'],
    until: [-8, '10:00'],
  },
  {
    person: 'Samira Khan',
    status: 'ended',
    reason: 'Bullying in comments',
    by: 'Tobi Okonkwo',
    started: [-19, '16:30'],
    until: [-12, '16:30'],
  },
  {
    person: 'Ethan Price',
    status: 'ended',
    reason: 'Suspicious links',
    by: 'Daniel Ubani',
    started: [-23, '11:15'],
    until: [-16, '11:15'],
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS);

function access(seed: AccessSeed, index: number, base: Date): AccessItem {
  return {
    id: `pause-${String(index + 1).padStart(3, '0')}`,
    person: person(seed.person),
    status: seed.status,
    reason: seed.reason,
    by: seed.by,
    startedAt: atDay(seed.started[0], seed.started[1], base),
    until: atDay(seed.until[0], seed.until[1], base),
  };
}

const TOLD_EVERYWHERE = 'by email and in the app';
const TOLD_IN_APP = 'in a notification';

/** The activity log the sample items imply: every hide, removal, pause and request. */
function seedActivity(state: Omit<FeedState, 'activity'>): ActivityEntry[] {
  const entries: Array<Omit<ActivityEntry, 'id'>> = [];
  for (const item of state.content) {
    if (!item.moderation) continue;
    const noun = item.kind;
    const isRemoved = item.status === 'removed';
    entries.push({
      at: item.moderation.at,
      admin: item.moderation.by,
      area: item.kind === 'post' ? 'posts' : 'reels',
      action: `${isRemoved ? 'Removed' : 'Hid'} ${noun}`,
      target: item.number,
      person: item.author.fullName,
      personExam: item.author.exam,
      reason: item.moderation.reason,
      detail: null,
      told: isRemoved ? TOLD_EVERYWHERE : TOLD_IN_APP,
      confirmedWithCode: isRemoved,
      link: { area: item.kind === 'post' ? 'posts' : 'reels', id: item.id },
    });
  }
  for (const item of state.comments) {
    if (!item.moderation) continue;
    entries.push({
      at: item.moderation.at,
      admin: item.moderation.by,
      area: 'comments',
      action: 'Removed comment',
      target: item.number,
      person: item.author.fullName,
      personExam: item.author.exam,
      reason: item.moderation.reason,
      detail: null,
      told: TOLD_IN_APP,
      confirmedWithCode: true,
      link: { area: 'comments', id: item.id },
    });
  }
  for (const item of state.photos) {
    if (item.moderation) {
      entries.push({
        at: item.moderation.at,
        admin: item.moderation.by,
        area: 'photos',
        action: 'Removed photo',
        target: `IMG ${item.fileName}`,
        person: item.author.fullName,
        personExam: item.author.exam,
        reason: item.moderation.reason,
        detail: null,
        told: TOLD_IN_APP,
        confirmedWithCode: false,
        link: { area: 'photos', id: item.id },
      });
    }
    if (item.descriptionAskedAt) {
      entries.push({
        at: item.descriptionAskedAt,
        admin: 'Grace Adeyemi',
        area: 'photos',
        action: 'Asked to describe',
        target: `IMG ${item.fileName}`,
        person: item.author.fullName,
        personExam: item.author.exam,
        reason: 'No description for screen readers',
        detail: null,
        told: TOLD_IN_APP,
        confirmedWithCode: false,
        link: { area: 'photos', id: item.id },
      });
    }
  }
  for (const item of state.access) {
    const common = {
      area: 'access' as const,
      target: item.person.fullName,
      person: item.person.fullName,
      personExam: item.person.exam,
      link: null,
    };
    entries.push({
      ...common,
      at: item.startedAt,
      admin: item.by,
      action: 'Paused posting',
      reason: item.reason,
      detail: `${daysBetween(item.startedAt, item.until)} days`,
      told: TOLD_EVERYWHERE,
      confirmedWithCode: true,
    });
    if (item.status === 'restoredEarly') {
      entries.push({
        ...common,
        at: item.until,
        admin: item.by,
        action: 'Posting restored',
        reason: 'Agreed to the feed rules',
        detail: 'Early',
        told: TOLD_EVERYWHERE,
        confirmedWithCode: false,
      });
    } else if (item.status === 'ended') {
      entries.push({
        ...common,
        at: item.until,
        admin: 'StudiPod',
        action: 'Pause ended',
        reason: 'The pause finished',
        detail: `After ${daysBetween(item.startedAt, item.until)} days`,
        told: TOLD_EVERYWHERE,
        confirmedWithCode: false,
      });
    }
  }
  entries.push(...sampleCollectionActivity(state.collections));
  entries.push(...sampleStoryActivity(state.stories));
  return entries
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((entry, index) => ({ ...entry, id: `activity-${String(index + 1).padStart(4, '0')}` }));
}

/** A fresh copy of the sample feed. */
export function createSampleFeed(base: Date = new Date()): FeedState {
  const state = {
    content: [
      ...POSTS.map((seed) => content('post', seed, base)),
      ...REELS.map((seed) => content('reel', seed, base)),
    ].sort((a, b) => b.postedAt.localeCompare(a.postedAt)),
    comments: COMMENTS.map((seed) => comment(seed, base)).sort((a, b) =>
      b.postedAt.localeCompare(a.postedAt),
    ),
    photos: PHOTOS.map((seed) => photo(seed, base)).sort((a, b) =>
      b.postedAt.localeCompare(a.postedAt),
    ),
    access: ACCESS.map((seed, index) => access(seed, index, base)),
  };
  const collections = sampleCollections(state.content, base);
  const stories = sampleStories(base);
  const photos = state.photos.map((item) => ({
    ...item,
    postId: postOf(item, state.content)?.id ?? null,
  }));
  return {
    ...state,
    photos,
    collections,
    stories,
    activity: seedActivity({ ...state, photos, collections, stories }),
  };
}

/** The sample post a photo belongs to: same author, and its text starts the same way. */
function postOf(photo: PhotoItem, content: ReadonlyArray<ContentItem>): ContentItem | null {
  const start = photo.postText.replace(/…$/, '');
  return (
    content.find(
      (item) =>
        item.kind === 'post' && item.author.id === photo.author.id && item.text.startsWith(start),
    ) ?? null
  );
}
