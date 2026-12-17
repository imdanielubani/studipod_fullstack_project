import type { CandidateProfile } from '@/features/matching/api/contract';

import { PEOPLE } from './sample-messages';

/**
 * View profile for Messages' sample conversations (sample mode only). Built from Messages'
 * own sample people, so Find partners needs no sample people of its own.
 */
const FACTORS: CandidateProfile['factors'] = [
  { key: 'exam', score: 100, detail: 'Same exam and month: Final FRCA, Sep 2027' },
  { key: 'availability', score: 80, detail: '4 study days in common' },
  { key: 'subjects', score: 80, detail: '4 subjects in common' },
  { key: 'weakAreas', score: 70, detail: 'Strong in Physics, your weak area' },
  { key: 'timezone', score: 100, detail: 'Same timezone (GMT+0)' },
];

/** Weekday evenings in London, as their Availability would read. */
const STUDY_DAYS: [string, string][] = [
  ['2027-09-13', '2027-09-13T18:00:00.000Z'],
  ['2027-09-14', '2027-09-14T18:00:00.000Z'],
  ['2027-09-15', '2027-09-15T18:00:00.000Z'],
  ['2027-09-16', '2027-09-16T18:00:00.000Z'],
  ['2027-09-17', '2027-09-17T18:00:00.000Z'],
];

const SAMPLE_AVAILABILITY: CandidateProfile['availability'] = {
  visible: true,
  timezone: 'Europe/London',
  windows: STUDY_DAYS.map(([date, startsAt]) => ({
    date,
    slot: 'evening',
    // In September London is GMT+1: 19:00 there is 18:00 UTC.
    start: '19:00',
    end: '21:00',
    startsAt,
    endsAt: startsAt.replace('T18:', 'T20:'),
  })),
};

const SUBJECTS = [
  'Physics & clinical measurement',
  'Physiology',
  'Pharmacology',
  'Clinical anaesthesia',
  'Intensive care medicine',
];

export function sampleConversationProfile(profileId: string): CandidateProfile | undefined {
  const person = Object.values(PEOPLE).find((entry) => entry.profileId === profileId);
  if (!person) return undefined;
  return {
    id: person.profileId,
    name: person.name,
    firstName: person.firstName,
    initials: person.initials,
    photoUrl: null,
    profession: person.profession,
    city: person.city,
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    localTime: '16:45',
    match: 88,
    rating: 'excellent',
    isOnline: person.isOnline,
    lastSeenAt: null,
    presenceVisible: true,
    sessions: 12,
    joinedAt: '2026-03-01T00:00:00.000Z',
    examId: 'final-frca',
    examName: 'Final FRCA',
    matchKind: 'exact',
    theirExamId: 'final-frca',
    theirExamName: 'Final FRCA',
    categoryName: 'Anaesthetics',
    sharedExams: [],
    sharedCount: 1,
    reasons: [],
    relation: 'connected',
    specialty: 'Anaesthetics',
    educationLevel: 'Postgraduate degree',
    languages: ['English'],
    memberSince: '2026-03-01T00:00:00.000Z',
    exam: { id: 'final-frca', name: 'Final FRCA', date: 'Sep 2027' },
    exams: [
      { id: 'final-frca', name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
    ],
    about: `${person.profession} in ${person.city} sitting the Final FRCA in September 2027.`,
    subjects: SUBJECTS,
    weakAreas: ['Intensive care medicine'],
    factors: FACTORS,
    examDays: STUDY_DAYS.map(([date]) => date),
    availability: SAMPLE_AVAILABILITY,
    attendance: { attended: 11, booked: 12 },
    replyTime: '< 1 h',
    connectedSince: null,
    sessionsTogether: 0,
    requestId: null,
    canMessage: true,
  };
}
