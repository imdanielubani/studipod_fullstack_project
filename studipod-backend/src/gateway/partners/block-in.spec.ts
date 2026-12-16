import type { Prisma } from '../../database/prisma/generated/client';
import { blockIn } from './partner-connections.service';

function fakeTx(alreadyBlocked: boolean) {
  const tx = {
    userBlock: {
      findUnique: jest.fn().mockResolvedValue(alreadyBlocked ? { blockerId: 'amara' } : null),
      upsert: jest.fn().mockResolvedValue({}),
    },
    partnership: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    connectionRequest: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  return { tx, client: tx as unknown as Prisma.TransactionClient };
}

describe('blockIn', () => {
  it('alerts Moderation about a new block, with where it happened', async () => {
    const { tx, client } = fakeTx(false);
    const cases = { fileBlock: jest.fn().mockResolvedValue({ caseId: 'case-1', repeated: false }) };

    const alert = await blockIn(client, cases, 'amara', 'marcus', 'messages', {
      context: 'conversation',
      conversationId: 'conversation-1',
    });

    expect(alert).toEqual({ caseId: 'case-1', repeated: false });
    expect(tx.userBlock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { blockerId: 'amara', blockedId: 'marcus', source: 'MESSAGES' },
      }),
    );
    expect(cases.fileBlock).toHaveBeenCalledWith(
      client,
      {
        blockerId: 'amara',
        blockedId: 'marcus',
        source: 'messages',
        context: 'conversation',
        conversationId: 'conversation-1',
      },
      expect.any(Date),
    );
  });

  it('passes the report’s case for Report + Also block', async () => {
    const { client } = fakeTx(false);
    const cases = { fileBlock: jest.fn().mockResolvedValue(null) };
    await blockIn(client, cases, 'amara', 'marcus', 'partners', { reportCaseId: 'case-9' });
    expect(cases.fileBlock).toHaveBeenCalledWith(
      client,
      expect.objectContaining({ reportCaseId: 'case-9' }),
      expect.any(Date),
    );
  });

  it('doesn’t alert again when they had already blocked the person', async () => {
    const { tx, client } = fakeTx(true);
    const cases = { fileBlock: jest.fn() };

    expect(await blockIn(client, cases, 'amara', 'marcus', 'partners')).toBeNull();

    expect(cases.fileBlock).not.toHaveBeenCalled();
    expect(tx.partnership.updateMany).toHaveBeenCalled();
  });
});
