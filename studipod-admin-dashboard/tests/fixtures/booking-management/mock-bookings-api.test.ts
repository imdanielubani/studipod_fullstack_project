import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import {
  NO_SESSION_FILTERS,
  type SessionListQuery,
  type SessionTab,
} from '@/features/booking-management/api/contract';
import {
  DEFAULT_SETTINGS,
  MOCK_CANDIDATES,
  createMockBookingsApi,
} from '@tests/fixtures/booking-management/mock-bookings-api';

const query = (tab: SessionTab, extra: Partial<SessionListQuery> = {}): SessionListQuery => ({
  tab,
  filters: NO_SESSION_FILTERS,
  search: '',
  page: 1,
  ...extra,
});

const make = () => createMockBookingsApi({ latencyMs: 0 });

describe('mock bookings api', () => {
  it('puts each session in the tab its status and phase belong to', async () => {
    const api = make();
    const live = await api.listSessions(query('inProgress'));
    expect(live.items.length).toBeGreaterThan(0);
    expect(live.items.every((s) => s.status === 'confirmed' && s.phase === 'inProgress')).toBe(
      true,
    );

    const upcoming = await api.listSessions(query('upcoming'));
    expect(upcoming.items.every((s) => s.status === 'confirmed' && s.phase === 'upcoming')).toBe(
      true,
    );

    const requests = await api.listSessions(query('requests'));
    expect(requests.items.every((s) => s.status === 'proposed' || s.pendingTime !== null)).toBe(
      true,
    );

    const history = await api.listSessions(query('history'));
    expect(history.items.every((s) => s.phase === 'past' && s.status !== 'proposed')).toBe(true);
  });

  it('searches by full name and filters by status', async () => {
    const api = make();
    const found = await api.listSessions(query('history', { search: 'kwame mensah' }));
    expect(found.items.length).toBeGreaterThan(0);
    expect(
      found.items.every((s) => s.participants.some((p) => p.fullName === 'Kwame Mensah')),
    ).toBe(true);

    const noShows = await api.listSessions(
      query('history', { filters: { ...NO_SESSION_FILTERS, status: 'noShow' } }),
    );
    expect(noShows.items.every((s) => s.status === 'noShow')).toBe(true);
  });

  it('needs a note to cancel and cancels as StudiPod', async () => {
    const api = make();
    const [first] = (await api.listSessions(query('upcoming'))).items;
    const error = await api.cancelSession(first!.id, '  ').catch((e: unknown) => e);
    expect(isApiError(error) && error.fieldErrors).toEqual([{ field: 'note', issue: 'required' }]);

    const cancelled = await api.cancelSession(first!.id, 'Reported for abuse');
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancellation).toMatchObject({ reason: 'admin', isLate: false });
    const again = await api.cancelSession(first!.id, 'Twice').catch((e: unknown) => e);
    expect(isApiError(again) && again.status).toBe(409);
  });

  it('reverses a disputed no-show and closes the dispute', async () => {
    const api = make();
    const open = await api.listDisputes({ status: 'open', page: 1 });
    expect(open.openCount).toBe(2);
    const kwame = open.items.find((d) => d.candidate.fullName === 'Kwame Mensah')!;
    expect(kwame.message).toContain('room never loaded');

    const resolved = await api.resolveDispute(kwame.id, { outcome: 'reversed', note: 'Log' });
    expect(resolved).toMatchObject({ status: 'reversed', note: 'Log' });
    const session = await api.getSession(kwame.session.id);
    const participant = session.participants.find((p) => p.id === kwame.candidate.id);
    expect(participant?.noShowReversedAt).not.toBeNull();
    expect((await api.listDisputes({ status: 'open', page: 1 })).openCount).toBe(1);
  });

  it('lists restricted candidates and lifts a restriction', async () => {
    const api = make();
    const rows = (await api.listReliability(1)).items;
    const ben = rows.find((row) => row.candidate.id === MOCK_CANDIDATES.ben.id);
    expect(ben?.restriction).not.toBeNull();

    await api.liftRestriction(MOCK_CANDIDATES.ben.id);
    const after = await api.getUserSessions(MOCK_CANDIDATES.ben.id);
    expect(after.restriction).toBeNull();

    await api.restrict({ userId: MOCK_CANDIDATES.ben.id, days: 3, note: 'Again' });
    expect((await api.getUserSessions(MOCK_CANDIDATES.ben.id)).restriction?.note).toBe('Again');
    const tooLong = await api
      .restrict({ userId: MOCK_CANDIDATES.ben.id, days: 91, note: 'Long' })
      .catch((e: unknown) => e);
    expect(isApiError(tooLong) && tooLong.code).toBe('VALIDATION_FAILED');
  });

  it('validates and saves settings', async () => {
    const api = make();
    const bad = await api
      .saveSettings({
        ...DEFAULT_SETTINGS,
        visibility: { ...DEFAULT_SETTINGS.visibility, private: false },
      })
      .catch((e: unknown) => e);
    expect(isApiError(bad) && bad.fieldErrors).toContainEqual({
      field: 'visibility.private',
      issue: 'required',
    });

    const saved = await api.saveSettings({ ...DEFAULT_SETTINGS, weeklyBookingLimit: 5 });
    expect(saved.settings.weeklyBookingLimit).toBe(5);
    expect(saved.updatedBy?.fullName).toBe('Daniel Ubani');
    expect((await api.getSettings()).defaults).toEqual(DEFAULT_SETTINGS);
  });

  it('summarises the period with one bucket per day', async () => {
    const summary = await make().getSummary({ period: '7d' });
    expect(summary.series).toHaveLength(7);
    expect(summary.range.bucket).toBe('day');
    expect(summary.totals.cancelRate).toBeGreaterThanOrEqual(0);
    expect(summary.totals.cancelRate).toBeLessThanOrEqual(1);
  });

  it('has feedback only on completed sessions, with private comments', async () => {
    const api = make();
    const history = (await api.listSessions(query('history'))).items;
    const details = await Promise.all(history.map((s) => api.getSession(s.id)));
    const rated = details.filter((s) => s.feedback.length > 0);
    expect(rated.length).toBeGreaterThan(0);
    expect(rated.every((s) => s.status === 'completed')).toBe(true);
    expect(details.some((s) => s.status === 'completed' && s.feedback.length === 0)).toBe(true);
    const all = rated.flatMap((s) => s.feedback);
    expect(all.every((f) => f.rating >= 1 && f.rating <= 5)).toBe(true);
    expect(all.every((f) => f.author.email.includes('***@'))).toBe(true);
    expect(all.some((f) => f.reported)).toBe(true);
    expect(all.some((f) => f.author.fullName === 'Sarah Okafor')).toBe(true);
    // The list never carries feedback.
    expect(history.every((s) => !('feedback' in s))).toBe(true);
  });

  it('totals the ratings partners gave and the feedback someone gave', async () => {
    const api = make();
    const emily = await api.getUserSessions(MOCK_CANDIDATES.emily.id);
    // Chidi Nwosu 5, Amara Obi 3, Sarah Okafor gave none.
    expect(emily.totals).toMatchObject({ feedbackReceived: 2, averageRating: 4, feedbackGiven: 3 });
    const kwame = await api.getUserSessions(MOCK_CANDIDATES.kwame.id);
    expect(kwame.totals).toMatchObject({ feedbackReceived: 0, averageRating: null });
  });

  it('answers 404 for an unknown session', async () => {
    const error = await make()
      .getSession('ses_missing')
      .catch((e: unknown) => e);
    expect(isApiError(error) && error.status).toBe(404);
  });
});
