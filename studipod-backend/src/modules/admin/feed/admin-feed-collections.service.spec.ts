import { ApiException } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import type { PrismaService } from '../../../database/prisma.service';
import { Prisma } from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { AdminFeedChallengesService } from './admin-feed-challenges.service';
import { AdminFeedCollectionsService } from './admin-feed-collections.service';
import type { AdminFeedPeopleService } from './admin-feed-people.service';
import type { AdminFeedRecorder } from './admin-feed-recorder.service';

const ID = '0193a0b4-0000-7000-8000-0000000000c1';
const OWNER = '0193a0b4-0000-7000-8000-00000000000a';
const REPORTER = '0193a0b4-0000-7000-8000-00000000000b';
const admin = { id: 'admin-1', email: 'daniel@studipod.com' } as AuthenticatedAdministrator;
const context = {} as RequestContext;

function setup(row: { status: 'LIVE' | 'REMOVED'; openReports?: number; title?: string }) {
  const feedCollection = {
    findUnique: jest.fn(() =>
      Promise.resolve({
        id: ID,
        number: 42,
        title: row.title ?? 'Answers to paper 2',
        status: row.status,
        ownerId: OWNER,
        reports: Array.from({ length: row.openReports ?? 0 }, (_, i) => ({ id: `r${i}` })),
      }),
    ),
    updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
    count: jest.fn(() => Promise.resolve(0)),
  };
  const $transaction = jest.fn((write: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
    write({ feedCollection }),
  );
  const prisma = { feedCollection, $transaction };
  const recorder = {
    log: jest.fn(() => Promise.resolve('activity-1')),
    resolveReports: jest.fn(() => Promise.resolve([REPORTER])),
    finish: jest.fn(() => Promise.resolve()),
  };
  const challenges = { start: jest.fn(() => Promise.resolve({ challengeId: 'ch-1' })) };
  const service = new AdminFeedCollectionsService(
    prisma as unknown as PrismaService,
    {} as AdminFeedPeopleService,
    recorder as unknown as AdminFeedRecorder,
    challenges as unknown as AdminFeedChallengesService,
  );
  return { service, prisma, recorder, challenges };
}

async function failure(promise: Promise<unknown>): Promise<{ code: string; field?: string }> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiException) return { code: error.code, field: error.details[0]?.issue };
    throw error;
  }
  throw new Error('Expected it to fail');
}

const noticeKeys = (recorder: ReturnType<typeof setup>['recorder']) =>
  (
    recorder.finish.mock.calls[0] as unknown as [
      unknown,
      unknown,
      unknown,
      unknown,
      { key: string }[],
    ]
  )[4].map((notice) => notice.key);

describe('AdminFeedCollectionsService', () => {
  it('is not found for a malformed id', async () => {
    const { service } = setup({ status: 'LIVE' });
    expect((await failure(service.item('nope'))).code).toBe('feed.not_found');
    expect(
      (await failure(service.act(admin, 'nope', 'dismiss', { reason: 'x' }, context))).code,
    ).toBe('feed.not_found');
  });

  it('needs a reason for every change', async () => {
    const { service } = setup({ status: 'LIVE', openReports: 1 });
    expect((await failure(service.act(admin, ID, 'dismiss', { reason: '  ' }, context))).code).toBe(
      'VALIDATION_FAILED',
    );
  });

  describe('dismiss', () => {
    it('ends the open reports and tells the people who sent them', async () => {
      const { service, recorder } = setup({ status: 'LIVE', openReports: 2 });
      const result = await service.act(admin, ID, 'dismiss', { reason: 'Fine' }, context);
      expect(result).toEqual({ area: 'collections', id: ID });
      expect(recorder.log).toHaveBeenCalledWith(
        expect.anything(),
        admin,
        expect.objectContaining({
          area: 'COLLECTIONS',
          action: 'Dismissed reports',
          target: 'COLLECTION-42',
          historyWord: 'Reports dismissed',
        }),
      );
      expect(noticeKeys(recorder)).toEqual(['feed.report-reviewed']);
    });

    it('has nothing to decide without open reports', async () => {
      const { service } = setup({ status: 'LIVE', openReports: 0 });
      expect(
        (await failure(service.act(admin, ID, 'dismiss', { reason: 'Fine' }, context))).code,
      ).toBe('feed.already_decided');
    });
  });

  describe('rename', () => {
    it('saves the new title, ends the reports and tells the owner in the app', async () => {
      const { service, prisma, recorder } = setup({ status: 'LIVE', openReports: 1 });
      await service.act(
        admin,
        ID,
        'rename',
        { reason: 'Shares exam answers.', title: '  Paper 2   notes ' },
        context,
      );
      expect(prisma.feedCollection.updateMany).toHaveBeenCalledWith({
        where: { id: ID, status: 'LIVE' },
        data: expect.objectContaining({ title: 'Paper 2 notes' }) as unknown,
      });
      expect(recorder.log).toHaveBeenCalledWith(
        expect.anything(),
        admin,
        expect.objectContaining({
          action: 'Renamed collection',
          told: 'in a notification',
          historyDetail: 'From “Answers to paper 2” to “Paper 2 notes”. Shares exam answers.',
        }),
      );
      expect(noticeKeys(recorder)).toEqual(['feed.report-reviewed', 'feed.collection-renamed']);
    });

    it('needs a new title that is different and free', async () => {
      const missing = setup({ status: 'LIVE' });
      expect(
        await failure(missing.service.act(admin, ID, 'rename', { reason: 'x' }, context)),
      ).toEqual({ code: 'VALIDATION_FAILED', field: 'required' });

      const same = setup({ status: 'LIVE' });
      expect(
        await failure(
          same.service.act(
            admin,
            ID,
            'rename',
            { reason: 'x', title: 'ANSWERS to paper 2' },
            context,
          ),
        ),
      ).toEqual({ code: 'VALIDATION_FAILED', field: 'unchanged' });

      const taken = setup({ status: 'LIVE' });
      taken.prisma.feedCollection.count.mockResolvedValueOnce(1);
      expect(
        (
          await failure(
            taken.service.act(admin, ID, 'rename', { reason: 'x', title: 'Notes' }, context),
          )
        ).code,
      ).toBe('feed.invalid_state');
    });

    it('turns a racing duplicate name into "invalid state"', async () => {
      const { service, prisma } = setup({ status: 'LIVE' });
      prisma.$transaction.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: 'x' }),
      );
      expect(
        (await failure(service.act(admin, ID, 'rename', { reason: 'x', title: 'Notes' }, context)))
          .code,
      ).toBe('feed.invalid_state');
    });
  });

  describe('remove', () => {
    it('emails a code first and changes nothing yet', async () => {
      const { service, prisma, challenges } = setup({ status: 'LIVE', openReports: 1 });
      const result = await service.act(
        admin,
        ID,
        'remove',
        { reason: 'Names a patient.' },
        context,
      );
      expect(result).toEqual({ challenge: { challengeId: 'ch-1' } });
      expect(challenges.start).toHaveBeenCalledWith(
        admin,
        'REMOVE',
        { kind: 'collection', id: ID, reason: 'Names a patient.' },
        'removing COLLECTION-42',
        context,
      );
      expect(prisma.feedCollection.updateMany).not.toHaveBeenCalled();
    });

    it('removes it once confirmed: the owner is told everywhere, the reporters hear back', async () => {
      const { service, prisma, recorder } = setup({ status: 'LIVE', openReports: 1 });
      await service.confirmed(
        admin,
        { kind: 'collection', id: ID, reason: 'Names a patient.' },
        context,
      );
      expect(prisma.feedCollection.updateMany).toHaveBeenCalledWith({
        where: { id: ID, status: 'LIVE' },
        data: expect.objectContaining({ status: 'REMOVED', moderatedById: 'admin-1' }) as unknown,
      });
      expect(recorder.log).toHaveBeenCalledWith(
        expect.anything(),
        admin,
        expect.objectContaining({
          action: 'Removed collection',
          told: 'by email and in the app',
          confirmedWithCode: true,
        }),
      );
      expect(noticeKeys(recorder)).toEqual(['feed.collection-removed', 'feed.report-reviewed']);
    });

    it('only removes a live collection', async () => {
      const { service } = setup({ status: 'REMOVED' });
      expect((await failure(service.act(admin, ID, 'remove', { reason: 'x' }, context))).code).toBe(
        'feed.invalid_state',
      );
    });
  });

  describe('restore', () => {
    it('brings it back and tells the owner in the app', async () => {
      const { service, prisma, recorder } = setup({ status: 'REMOVED' });
      await service.act(admin, ID, 'restore', { reason: 'Reviewed again.' }, context);
      expect(prisma.feedCollection.updateMany).toHaveBeenCalledWith({
        where: { id: ID, status: 'REMOVED' },
        data: { status: 'LIVE', moderatedById: null, moderatedAt: null, moderationReason: null },
      });
      expect(recorder.resolveReports).not.toHaveBeenCalled();
      expect(noticeKeys(recorder)[0]).toBe('feed.collection-restored');
    });

    it('waits for a rename when the owner made another collection with this name', async () => {
      const { service, prisma } = setup({ status: 'REMOVED' });
      prisma.feedCollection.count.mockResolvedValueOnce(1);
      expect(
        (await failure(service.act(admin, ID, 'restore', { reason: 'x' }, context))).code,
      ).toBe('feed.invalid_state');
      expect(prisma.feedCollection.updateMany).not.toHaveBeenCalled();
    });

    it('only restores a removed collection', async () => {
      const { service } = setup({ status: 'LIVE' });
      expect(
        (await failure(service.act(admin, ID, 'restore', { reason: 'x' }, context))).code,
      ).toBe('feed.invalid_state');
    });
  });
});
