import { samplePhoto } from '@tests/fixtures/user-management/mock-photos';

import type { FeedPerson } from '@/features/feed-moderation/api/contract';

type PersonSeed = [
  fullName: string,
  exam: string,
  profession: string,
  joined: string,
  posts: number,
  earlierReports: number,
  email?: string,
];

const SEEDS: ReadonlyArray<PersonSeed> = [
  ['Ifeoma Nwosu', 'Final FRCA', 'Medical doctor', 'Oct 2026', 38, 0, 'ifeoma.nwosu@nhs.net'],
  ['Chidi Okafor', 'Final FRCA', 'Medical doctor', 'Jun 2026', 52, 0],
  ['Marcus Green', 'AWS Solutions Architect', 'Cloud engineer', 'Aug 2026', 17, 0],
  ['Kevin Shaw', 'Final FRCA', 'Medical doctor', 'Sep 2026', 12, 2, 'kevin.shaw@outlook.com'],
  ['Sarah Kelly', 'Final FRCA', 'Medical doctor', 'May 2026', 41, 0],
  ['Kwame Mensah', 'Final FRCA', 'Medical doctor', 'Dec 2026', 1, 0],
  ['Priya Shah', 'GPhC registration exam', 'Pharmacist', 'Jul 2026', 29, 0],
  ['Alex Morgan', 'ACCA', 'Accountant', 'Nov 2026', 6, 3, 'alex.morgan@gmail.com'],
  ['Hannah Lee', 'GPhC registration exam', 'Pharmacist', 'Dec 2026', 1, 0],
  ['Tunde Bakare', 'PLAB 1', 'Medical doctor', 'Dec 2026', 1, 0],
  ['Oliver Bennett', 'USMLE Step 1', 'Medical student', 'Nov 2026', 9, 0],
  ['Oluwaseun Bello', 'Final FRCA', 'Medical doctor', 'Sep 2026', 14, 1],
  ['James Mitchell', 'PLAB 1', 'Medical doctor', 'Oct 2026', 8, 0],
  ['Tom Walker', 'MRCP Part 1', 'Medical doctor', 'Aug 2026', 64, 2, 'tom.walker@nhs.net'],
  ['Rahul Patel', 'USMLE Step 1', 'Medical student', 'Sep 2026', 22, 1],
  ['Ben Turner', 'ACCA', 'Accountant', 'Oct 2026', 11, 1],
  ['Hannah Wright', 'CFA Level I', 'Financial analyst', 'Jul 2026', 19, 0],
  ['Joseph Adeyemi', 'Final FRCA', 'Medical doctor', 'Jun 2026', 33, 0],
  ['Aisha Mohammed', 'GPhC registration exam', 'Pharmacist', 'Aug 2026', 26, 0],
  ['Musa Ibrahim', 'PLAB 1', 'Medical doctor', 'Sep 2026', 7, 2, 'musa.ibrahim@gmail.com'],
  ['Ethan Price', 'USMLE Step 1', 'Medical student', 'Oct 2026', 5, 1, 'ethan.price@yahoo.com'],
  ['Chloe Adams', 'CFA Level I', 'Financial analyst', 'Sep 2026', 13, 0],
  ['Samira Khan', 'MRCP Part 1', 'Medical doctor', 'Jul 2026', 18, 2, 'samira.khan@gmail.com'],
  ['Lucy Hammond', 'Final FRCA', 'Medical doctor', 'Oct 2026', 4, 1],
  ['Victor Ade', 'ACCA', 'Accountant', 'Aug 2026', 10, 3, 'victor.ade@outlook.com'],
  ['James Carter', 'AWS Solutions Architect', 'Cloud engineer', 'Sep 2026', 6, 0],
  ['Fatima Bello', 'PLAB 1', 'Medical doctor', 'Dec 2026', 3, 0],
  ['Grace Eze', 'USMLE Step 1', 'Medical student', 'Dec 2026', 2, 0],
];

const slug = (fullName: string) => fullName.toLowerCase().replace(/[^a-z]+/g, '.');

/** Candidates in the sample feed, by full name. */
export const PEOPLE: Readonly<Record<string, FeedPerson>> = Object.fromEntries(
  SEEDS.map(([fullName, exam, profession, joined, posts, earlierReports, email], index) => [
    fullName,
    {
      id: `sample-candidate-${String(index + 1).padStart(3, '0')}`,
      fullName,
      email: email ?? `${slug(fullName)}@gmail.com`,
      avatarUrl: samplePhoto(index),
      exam,
      profession,
      joined,
      posts,
      earlierReports,
    },
  ]),
);

export function person(fullName: string): FeedPerson {
  const found = PEOPLE[fullName];
  if (!found) throw new Error(`No sample candidate called ${fullName}`);
  return found;
}

/** Administrators who appear in the sample activity. */
export const SAMPLE_ADMINS = ['Daniel Ubani', 'Grace Adeyemi', 'Tobi Okonkwo'] as const;
