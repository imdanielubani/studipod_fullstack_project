import type { ApiSession, SessionParticipant } from '@/features/sessions/api';

/** Sessions as the API sends them, for the Sessions tests. */
export const TZ = 'Europe/London';
export const NOW = new Date('2026-12-12T10:00:00.000Z');

export const SARAH: SessionParticipant = {
  id: 'p-sarah',
  fullName: 'Sarah Kingsley',
  firstName: 'Sarah',
  initials: 'SK',
  avatarUrl: null,
  profession: 'Anaesthetics trainee',
  city: 'Leeds',
  timeZone: TZ,
  isConnected: true,
  role: 'invitee',
  response: 'accepted',
  noShowAt: null,
};

export function apiSession(overrides: Partial<ApiSession> = {}): ApiSession {
  return {
    id: 's1',
    title: 'Pharmacology',
    subject: 'Pharmacology',
    exam: { id: 'final-frca', name: 'Final FRCA' },
    kind: 'booked',
    visibility: 'private',
    status: 'confirmed',
    phase: 'upcoming',
    startsAt: '2026-12-12T19:00:00.000Z',
    endsAt: '2026-12-12T20:00:00.000Z',
    minutes: 60,
    createdAt: '2026-12-10T18:40:00.000Z',
    organiserId: 'me',
    participants: [SARAH],
    myRole: 'organiser',
    myResponse: 'accepted',
    expiresAt: null,
    pendingTime: null,
    cancellation: null,
    cancellationMessage: null,
    joinOpensAt: '2026-12-12T18:50:00.000Z',
    canMarkNoShowAt: '2026-12-12T19:10:00.000Z',
    dispute: null,
    timeline: [
      { kind: 'proposed', at: '2026-12-10T18:40:00.000Z', actor: 'you' },
      { kind: 'confirmed', at: '2026-12-10T20:22:00.000Z', actor: 'partner' },
    ],
    ...overrides,
  };
}
