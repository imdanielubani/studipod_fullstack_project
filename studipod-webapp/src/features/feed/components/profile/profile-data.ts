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
  time: 'morning' | 'afternoon';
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
  'Software engineer': 'Tech',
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
type Overrides = Partial<Omit<ProfileDetails, 'sitting' | 'category'>>;

const OVERRIDES: Readonly<Record<string, Overrides>> = {
  [ME_ID]: { subjects: ['Pharmacology', 'Physiology'], weakAreas: ['Physics', 'Statistics'] },
  'chidi-okafor': {
    weakAreas: ['Ultrasound physics', 'Statistics'],
    followedBy: ['sarah-kelly', 'rahul-patel'],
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
    othersYouKnow: 0,
    education: 'Bachelor’s degree',
  },
  'grace-eze': {
    subjects: ['Physiology'],
    weakAreas: ['Physics'],
    followedBy: [],
    language: 'English',
  },
  'tom-walker': {
    weakAreas: ['Clinical measurement'],
    followedBy: ['sarah-kelly'],
    othersYouKnow: 3,
  },
  'ifeoma-nwosu': {
    subjects: ['Pharmacology', 'Physiology'],
    weakAreas: ['Physics'],
    followedBy: ['chidi-okafor', 'sarah-kelly'],
  },
  'tunde-bakare': { weakAreas: ['Statistics'], followedBy: ['sarah-kelly', 'ben-turner'] },
  'aisha-mohammed': { weakAreas: ['Physics'], followedBy: ['rahul-patel'], partnerLevel: 'any' },
  'marcus-green': { weakAreas: ['Cost optimisation'], followedBy: [], sessionMinutes: 45 },
  'priya-shah': {
    weakAreas: ['Physiology'],
    followedBy: ['ben-turner', 'sarah-kelly'],
    othersYouKnow: 4,
  },
  'hannah-wright': { weakAreas: ['Physics'], followedBy: [], sessionMinutes: 30 },
  'kemi-adeyemi': { weakAreas: ['Pharmacology'], followedBy: ['sarah-kelly'], sessionMinutes: 45 },
  'oliver-bennett': { weakAreas: ['Physics'], followedBy: [], education: 'Bachelor’s degree' },
  'joseph-adeyemi': { weakAreas: ['Law and ethics'], followedBy: [], sessionMinutes: 45 },
  'fatima-bello': { weakAreas: ['Clinical measurement'], followedBy: ['chidi-okafor'] },
  'james-carter': { weakAreas: ['Pharmacology'], followedBy: ['tom-walker'], partnerLevel: 'any' },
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
    ...overrides,
    sitting: SITTINGS[person.exam] ?? FALLBACK_SITTING,
  };
}

/** "Manchester, United Kingdom": every sample person lives in the UK. */
export const placeOf = (person: FeedPerson): string => `${person.location}, United Kingdom`;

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
const coverOf = (post: FeedPost | undefined): string => {
  const media = post?.media[0];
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
    cover: coverOf(entries[0]),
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
    collection('wins', 'wins', 'Wins', wins),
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

function rotate<T>(list: readonly T[], by: number): readonly T[] {
  if (list.length === 0) return list;
  const start = by % list.length;
  return [...list.slice(start), ...list.slice(0, start)];
}

/** Partners first (they follow back), then everyone else, never more than the count. */
export function followersOf(person: FeedPerson): readonly FeedPerson[] {
  const others = othersThan(person.id);
  const partners = others.filter((entry) => entry.relationship === 'partner');
  const rest = others.filter((entry) => entry.relationship !== 'partner');
  return [...partners, ...rest].slice(0, person.followerCount);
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
