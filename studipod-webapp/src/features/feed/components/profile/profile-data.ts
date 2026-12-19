import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import {
  FEED_PEOPLE,
  FEED_REELS,
  ME_ID,
  PARTNER_REEL_EXTRAS,
  postsBy,
} from '../../lib/sample-feed';
import type { FeedCollection, FeedPerson, FeedPost } from '../../lib/types';

/**
 * What a profile shows beyond the Feed's person record (design 20B · Feed, 10 · Profile):
 * the About tab's exam, subjects, weak areas and details, the "Followed by" line, the
 * collections and the followers lists. Sample content only; nothing is fetched.
 */

export type ExamSitting = {
  /** "SEP", on the red date tile. */
  month: string;
  day: string;
  /** "Wed 15 Sep 2027". */
  date: string;
  /** Morning or afternoon, or passed for an exam they have already sat; left out when unknown. */
  time?: 'morning' | 'afternoon' | 'passed';
};

export type ProfileDetails = {
  category: string;
  education: string;
  language: string;
  sessionMinutes: number;
  partnerLevel: 'similar' | 'any';
  sitting: ExamSitting;
  subjects: readonly string[];
  weakAreas: readonly string[];
  /** People you know who follow them, first two named. */
  followedBy: readonly string[];
  /** How many more people you know follow them. */
  othersYouKnow: number;
  /** How many more people follow them that you don’t know ("and 57 others"). */
  othersFollowing: number;
  /** Nobody you know follows them yet and they joined this month: "New to StudiPod". */
  isNew: boolean;
};

const SITTINGS: Readonly<Record<string, ExamSitting>> = {
  'Final FRCA': { month: 'SEP', day: '15', date: 'Wed 15 Sep 2027', time: 'morning' },
  'Primary FRCA': { month: 'MAR', day: '10', date: 'Wed 10 Mar 2027', time: 'morning' },
  'AWS Solutions Architect': { month: 'FEB', day: '4', date: 'Thu 4 Feb 2027', time: 'afternoon' },
  'GPhC Registration Assessment': {
    month: 'JUN',
    day: '24',
    date: 'Thu 24 Jun 2027',
    time: 'morning',
  },
  'ACCA Strategic Professional': {
    month: 'MAR',
    day: '11',
    date: 'Thu 11 Mar 2027',
    time: 'afternoon',
  },
};

const CATEGORIES: Readonly<Record<string, string>> = {
  'Medical doctor': 'Medical',
  'Software engineer': 'Technology',
  Pharmacist: 'Pharmacy',
  Accountant: 'Finance',
};

const SUBJECTS: Readonly<Record<string, readonly string[]>> = {
  'Final FRCA': ['Physics', 'Pharmacology', 'Physiology', 'Clinical measurement'],
  'Primary FRCA': ['Physiology', 'Pharmacology', 'Physics', 'Anatomy'],
  'AWS Solutions Architect': ['Networking', 'Security', 'Storage', 'Cost optimisation'],
  'GPhC Registration Assessment': ['Calculations', 'Clinical pharmacy', 'Law and ethics'],
  'ACCA Strategic Professional': ['Strategic reporting', 'Business leadership', 'Audit'],
};

/** Per person: which subjects they lead with, what they find hard, and who follows them. */
type Overrides = Partial<Omit<ProfileDetails, 'category'>>;

const MARCH: ExamSitting = { month: 'MAR', day: '9', date: 'Tue 9 Mar 2027' };
const JUNE: ExamSitting = { month: 'JUN', day: '16', date: 'Wed 16 Jun 2027' };
const SEPTEMBER: ExamSitting = { month: 'SEP', day: '15', date: 'Wed 15 Sep 2027' };

/** Per person, as each profile in the design shows them. */
const OVERRIDES: Readonly<Record<string, Overrides>> = {
  [ME_ID]: {
    sitting: SEPTEMBER,
    subjects: ['Pharmacology', 'Physiology'],
    weakAreas: ['Physics', 'Statistics'],
  },
  'chidi-okafor': {
    weakAreas: ['Ultrasound physics', 'Statistics'],
    followedBy: ['sarah-kelly', 'rahul-patel', 'ben-turner'],
    othersYouKnow: 12,
  },
  'sarah-kelly': {
    subjects: ['Physiology', 'Clinical measurement', 'Pharmacology'],
    weakAreas: ['Statistics'],
    followedBy: ['chidi-okafor', 'ben-turner'],
    othersYouKnow: 9,
  },
  'rahul-patel': {
    subjects: ['Physics', 'Pharmacology'],
    weakAreas: ['Anatomy'],
    followedBy: ['sarah-kelly', 'chidi-okafor'],
    othersYouKnow: 6,
  },
  'ben-turner': {
    subjects: ['Anatomy', 'Physiology'],
    weakAreas: ['Pharmacology'],
    followedBy: ['chidi-okafor'],
    education: 'Bachelor’s degree',
  },
  'grace-eze': {
    sitting: SEPTEMBER,
    subjects: ['Pharmacology', 'Physiology'],
    weakAreas: ['Physics'],
  },
  'tom-walker': {
    weakAreas: ['Clinical measurement'],
    followedBy: ['sarah-kelly'],
    othersYouKnow: 3,
  },
  'ifeoma-nwosu': {
    sitting: SEPTEMBER,
    subjects: ['Physiology', 'Pharmacology'],
    weakAreas: ['Statistics'],
    followedBy: ['chidi-okafor', 'sarah-kelly'],
  },
  'tunde-bakare': {
    sitting: MARCH,
    subjects: ['Physics', 'Clinical measurement'],
    weakAreas: ['Pharmacology'],
    followedBy: ['sarah-kelly', 'ben-turner'],
    sessionMinutes: 90,
    partnerLevel: 'any',
  },
  'aisha-mohammed': {
    sitting: SEPTEMBER,
    subjects: ['Pharmacology', 'Physiology'],
    weakAreas: ['Physics'],
    followedBy: ['rahul-patel'],
    sessionMinutes: 45,
  },
  'marcus-green': {
    sitting: { month: 'DEC', day: '2', date: 'Wed 2 Dec 2026', time: 'passed' },
    subjects: ['Networking', 'Security'],
    weakAreas: ['Storage'],
    followedBy: ['rahul-patel'],
    othersFollowing: 57,
    education: 'Bachelor’s degree',
    sessionMinutes: 45,
    partnerLevel: 'any',
  },
  'priya-shah': {
    sitting: MARCH,
    subjects: ['Physiology', 'Pharmacology'],
    weakAreas: ['Clinical measurement'],
    followedBy: ['ben-turner'],
    othersFollowing: 127,
  },
  'hannah-wright': {
    sitting: JUNE,
    subjects: ['Anatomy', 'Physiology'],
    weakAreas: ['Pharmacology'],
    isNew: true,
    education: 'Bachelor’s degree',
    partnerLevel: 'any',
  },
  'kemi-adeyemi': {
    sitting: MARCH,
    subjects: ['Physics', 'Clinical measurement'],
    weakAreas: ['Pharmacology'],
    followedBy: ['sarah-kelly'],
  },
  'oliver-bennett': {
    sitting: { month: 'MAY', day: '12', date: 'Wed 12 May 2027' },
    subjects: ['Clinical measurement', 'Physics'],
    weakAreas: ['Statistics'],
    followedBy: ['chidi-okafor'],
    sessionMinutes: 90,
  },
  'joseph-adeyemi': { weakAreas: ['Law and ethics'], sessionMinutes: 45 },
  'fatima-bello': {
    sitting: JUNE,
    subjects: ['Anatomy', 'Physiology'],
    weakAreas: ['Physics'],
    followedBy: ['sarah-kelly'],
    education: 'Bachelor’s degree',
  },
  'james-carter': {
    sitting: MARCH,
    subjects: ['Clinical cases', 'Pharmacology'],
    weakAreas: ['Physiology'],
    followedBy: ['chidi-okafor', 'rahul-patel', 'ben-turner'],
    partnerLevel: 'any',
  },
};

const FALLBACK_SITTING: ExamSitting = SITTINGS['Final FRCA']!;

export function profileDetails(person: FeedPerson): ProfileDetails {
  const overrides = OVERRIDES[person.id] ?? {};
  return {
    category: CATEGORIES[person.profession] ?? 'Medical',
    education: 'Postgraduate degree (Master’s or equivalent)',
    language: 'English',
    sessionMinutes: 60,
    partnerLevel: 'similar',
    subjects: SUBJECTS[person.exam] ?? [],
    weakAreas: [],
    followedBy: [],
    othersYouKnow: 0,
    othersFollowing: 0,
    isNew: false,
    sitting: SITTINGS[person.exam] ?? FALLBACK_SITTING,
    ...overrides,
  };
}

/** "Manchester, United Kingdom", "Lagos, Nigeria". */
export const placeOf = (person: FeedPerson): string =>
  `${person.location}, ${person.country ?? 'United Kingdom'}`;

export const firstNameOf = (person: Pick<FeedPerson, 'name'>): string =>
  person.name.split(' ')[0] ?? person.name;

/** A partner with a reel you haven't watched gets the coloured ring (it opens their reels). */
export function hasNewReel(personId: string, seenReels: Readonly<Record<string, true>>): boolean {
  return [...FEED_REELS, ...PARTNER_REEL_EXTRAS].some(
    (reel) => reel.authorId === personId && reel.isNew && !seenReels[reel.id],
  );
}

// Posts -----------------------------------------------------------------------------------

/** A profile's grid: newest first, without deleted posts. */
export function profilePosts(
  personId: string,
  deleted: Readonly<Record<string, true>> = {},
): readonly FeedPost[] {
  return postsBy(personId).filter((post) => !deleted[post.id]);
}

const isVideoPost = (post: FeedPost) => post.media[0]?.kind === 'video';
/** The first photo or video still among `posts` (text posts have none), or '' for none. */
const coverOf = (posts: readonly FeedPost[]): string => {
  const media = posts.find((post) => post.media.length > 0)?.media[0];
  if (!media) return '';
  return media.kind === 'photo' ? media.src : media.poster;
};

/**
 * A person's collections (design "Profile/Collection"): Reels first, then their first two
 * subjects, then Wins. Built from their posts; one with no posts is left out.
 */
export function profileCollections(person: FeedPerson): readonly FeedCollection[] {
  const posts = profilePosts(person.id);
  if (posts.length === 0) return [];
  const photos = posts.filter((post) => !isVideoPost(post));
  const reels = posts.filter(isVideoPost);
  const wins = photos.filter((post) =>
    post.media.some((media) => media.kind === 'photo' && media.src.includes('oral-practice')),
  );
  const subjects = profileDetails(person).subjects.slice(0, 2);
  const collection = (
    id: string,
    kind: FeedCollection['kind'],
    title: string,
    entries: readonly FeedPost[],
  ): FeedCollection => ({
    id,
    kind,
    title,
    cover: coverOf(entries),
    postIds: entries.map((post) => post.id),
  });
  const all = [
    collection('reels', 'reels', 'Reels', reels),
    ...subjects.map((subject, index) =>
      collection(
        subject.toLowerCase().replace(/\s+/g, '-'),
        'subject',
        subject,
        photos.filter((_, photoIndex) => photoIndex % subjects.length === index),
      ),
    ),
    // Your own profile shows Reels and your subjects, then New (design "Your profile").
    ...(person.id === ME_ID ? [] : [collection('wins', 'wins', 'Wins', wins)]),
  ];
  return all.filter((entry) => entry.postIds.length > 0);
}

export function findCollection(
  person: FeedPerson,
  collectionId: string,
): FeedCollection | undefined {
  return profileCollections(person).find((entry) => entry.id === collectionId);
}

// Followers and following -----------------------------------------------------------------

/** Shown on the first open of Followers and Following; Show more reveals the rest. */
export const CONNECTIONS_PAGE_SIZE = 6;

function othersThan(personId: string): readonly FeedPerson[] {
  return FEED_PEOPLE.filter((entry) => entry.id !== personId && entry.id !== ME_ID);
}

/** Position in a preferred order; anyone not in it keeps their place after it. */
function rankIn(order: readonly string[], id: string): number {
  const index = order.indexOf(id);
  return index === -1 ? order.length : index;
}

function rotate<T>(list: readonly T[], by: number): readonly T[] {
  if (list.length === 0) return list;
  const start = by % list.length;
  return [...list.slice(start), ...list.slice(0, start)];
}

/** Who follows whom first, as the design lists them; everyone else follows after. */
const FOLLOWERS_FIRST: Readonly<Record<string, readonly string[]>> = {
  'chidi-okafor': [
    'sarah-kelly',
    'rahul-patel',
    'ifeoma-nwosu',
    'tom-walker',
    'james-carter',
    'grace-eze',
    'ben-turner',
  ],
};

/**
 * The design’s order where it has one, otherwise partners first (they follow back), then
 * everyone else, never more than the count.
 */
export function followersOf(person: FeedPerson): readonly FeedPerson[] {
  const first = FOLLOWERS_FIRST[person.id] ?? [];
  const others = [...othersThan(person.id)].sort(
    (a, b) => rankIn(first, a.id) - rankIn(first, b.id),
  );
  const partners = others.filter((entry) => entry.relationship === 'partner');
  const rest = others.filter((entry) => entry.relationship !== 'partner');
  const ordered = first.length > 0 ? others : [...partners, ...rest];
  return ordered.slice(0, person.followerCount);
}

export function followingOf(person: FeedPerson): readonly FeedPerson[] {
  const index = FEED_PEOPLE.findIndex((entry) => entry.id === person.id);
  return rotate(othersThan(person.id), Math.max(index, 0) + 3).slice(0, person.followingCount);
}

export function matchesName(person: FeedPerson, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === '' || person.name.toLowerCase().includes(needle);
}

// Links -----------------------------------------------------------------------------------

/** Feed people with a conversation in Messages; the rest open the Messages list. */
const CONVERSATIONS: Readonly<Record<string, string>> = {
  'sarah-kelly': 'sarah',
  'chidi-okafor': 'chidi',
  'rahul-patel': 'rahul',
  'ben-turner': 'ben',
  'grace-eze': 'grace',
};

/** The sample: the id of your chat with a sample partner (null when there is none). */
export function sampleChatId(personId: string): string | null {
  return CONVERSATIONS[personId] ?? null;
}

export function messageHref(personId: string): Route {
  const conversation = CONVERSATIONS[personId];
  return conversation
    ? (`${SHELL_ROUTES.messages}/${conversation}` as Route)
    : SHELL_ROUTES.messages;
}

/** A person's collection, under their profile (yours under /profile). */
export function collectionHref(personId: string, collectionId: string): Route {
  const base =
    personId === ME_ID ? SHELL_ROUTES.profile : `/people/${encodeURIComponent(personId)}`;
  return `${base}/collections/${encodeURIComponent(collectionId)}` as Route;
}

/** Phones open Followers and Following as pages. */
export function connectionsHref(personId: string, list: 'followers' | 'following'): Route {
  const base =
    personId === ME_ID ? SHELL_ROUTES.profile : `/people/${encodeURIComponent(personId)}`;
  return `${base}/${list}` as Route;
}
