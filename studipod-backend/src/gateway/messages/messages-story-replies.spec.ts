import { ApiException } from '../../common/exceptions/api.exception';
import type { PrismaService } from '../../database/prisma.service';
import { unavailableStory } from '../feed/feed-story-replies';
import { messageView, type MessageRow } from './message-views';
import { MessagesService, type MessageView } from './messages.service';

const ME = '0193a0b4-0000-7000-8000-00000000000a';
const PARTNER = '0193a0b4-0000-7000-8000-00000000000b';
const STORY = '0193a0b4-0000-7000-8000-0000000000d1';
const CONVERSATION = '0193a0b4-0000-7000-8000-0000000000c1';

function service(story: { ownerId: string } | null) {
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ emailVerifiedAt: new Date(), onboarding: null }),
      ),
    },
    partnership: {
      findMany: jest.fn(() => Promise.resolve([{ userAId: ME, userBId: PARTNER }])),
    },
    connectionRequest: { findMany: jest.fn(() => Promise.resolve([])) },
    userBlock: { findMany: jest.fn(() => Promise.resolve([])) },
    feedMute: { findMany: jest.fn(() => Promise.resolve([])) },
    feedUnfollow: { findMany: jest.fn(() => Promise.resolve([])) },
    feedStory: {
      findMany: jest.fn(() =>
        Promise.resolve(
          story
            ? [
                {
                  id: STORY,
                  ownerId: story.ownerId,
                  kind: 'PHOTO',
                  fileKey: 'k.jpg',
                  contentType: 'image/jpeg',
                  posterKey: null,
                  expiresAt: new Date(),
                },
              ]
            : [],
        ),
      ),
    },
  };
  const none = {} as never;
  const messages = new MessagesService(
    prisma as unknown as PrismaService,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
  );
  const sent = { id: 'm1' } as unknown as MessageView;
  const start = jest
    .spyOn(messages, 'start')
    .mockResolvedValue({ id: CONVERSATION } as Awaited<ReturnType<MessagesService['start']>>);
  const send = jest.spyOn(messages, 'send').mockResolvedValue(sent);
  return { messages, start, send, sent };
}

async function detailsOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiException) return error.details;
    throw error;
  }
  throw new Error('Expected an error');
}

describe('MessagesService.replyToStory', () => {
  it('opens the chat with the story’s owner and sends the reply with the story', async () => {
    const { messages, start, send, sent } = service({ ownerId: PARTNER });
    const result = await messages.replyToStory(ME, STORY, 'Good luck!');
    expect(start).toHaveBeenCalledWith(ME, PARTNER);
    expect(send).toHaveBeenCalledWith(
      ME,
      CONVERSATION,
      'Good luck!',
      undefined,
      undefined,
      undefined,
      { storyId: STORY },
    );
    expect(result).toEqual({ conversationId: CONVERSATION, message: sent });
  });

  it('refuses a story that is no longer available, sending nothing', async () => {
    const { messages, start, send } = service(null);
    expect(await detailsOf(messages.replyToStory(ME, STORY, 'Hi'))).toEqual([
      { field: 'storyId', issue: 'unavailable' },
    ]);
    expect(start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses the candidate’s own story', async () => {
    const { messages, send } = service({ ownerId: ME });
    expect(await detailsOf(messages.replyToStory(ME, STORY, 'Hi'))).toEqual([
      { field: 'storyId', issue: 'own' },
    ]);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('messageView with a story reply', () => {
  const row: MessageRow = {
    id: 'm1',
    conversationId: CONVERSATION,
    senderId: PARTNER,
    body: '🔥',
    createdAt: new Date('2026-12-19T10:00:00.000Z'),
    deliveredAt: null,
    seenAt: null,
    removedAt: null,
    editedAt: null,
    deletedAt: null,
    replyToId: null,
    storyId: STORY,
  };

  it('carries the story preview as the reader may see it, unavailable by default', () => {
    expect(messageView(row, ME).story).toEqual(unavailableStory(STORY));
    const card = { ...unavailableStory(STORY), isAvailable: true, kind: 'photo' as const };
    expect(messageView(row, ME, { ...emptyDetails(), stories: new Map([[STORY, card]]) })).toEqual(
      expect.objectContaining({ text: '🔥', story: card }),
    );
  });

  it('shows no story once the message is deleted or removed, nor on plain messages', () => {
    expect(messageView({ ...row, deletedAt: new Date() }, ME).story).toBeNull();
    expect(messageView({ ...row, removedAt: new Date() }, ME).story).toBeNull();
    expect(messageView({ ...row, storyId: null }, ME).story).toBeNull();
  });
});

function emptyDetails() {
  return {
    quoted: new Map(),
    reactions: new Map(),
    attachments: new Map(),
    links: new Map(),
    receiptsOff: new Set<string>(),
    groupOf: new Map(),
    senders: new Map(),
    blockedByMe: new Set<string>(),
  };
}
