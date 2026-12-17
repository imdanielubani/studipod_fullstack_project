import { ME, type Conversation, type ThreadItem } from './sample-messages';

/**
 * Where the Feed shows up in Messages (design 20B · Feed, "Messages and Settings"). Sample
 * mode only: `?preview=sharedPost` and `?preview=newChat`. Nothing here reaches the API.
 */

/** The post Daniel shared with Sarah Kelly (Chidi Okafor's ultrasound physics summary). */
export const SHARED_POST_ID = 'post-chidi-ultrasound';

const SHARED_TODAY: readonly ThreadItem[] = [
  { kind: 'date', id: 's-feed-d1', label: 'Today', shortLabel: 'Today' },
  {
    kind: 'text',
    id: 's-feed-1',
    from: ME,
    text: 'Here’s the Doppler sheet I mentioned. Worth a look before Thursday.',
    time: '19:42',
    status: 'seen',
    sharedPost: { postId: SHARED_POST_ID },
  },
  {
    kind: 'text',
    id: 's-feed-2',
    from: 'sarah',
    text: 'Perfect, saving it. I’ll bring questions on resolution.',
    time: '19:45',
  },
];

/** "Shared post in Messages": Sarah Kelly's chat ends with a post shared from the Feed. */
export function withSharedPost(conversations: readonly Conversation[]): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === 'sarah'
      ? {
          ...conversation,
          typing: undefined,
          updatedAt: 1945,
          timeLabel: '19:45',
          items: [...conversation.items, ...SHARED_TODAY],
        }
      : conversation,
  );
}

/**
 * "Messages, new chat": a chat with Chidi Okafor opened from the Feed with nothing written
 * yet. The thread says it is the start of the conversation.
 */
export function withNewChat(conversations: readonly Conversation[]): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === 'chidi'
      ? { ...conversation, items: [], isFreshChat: true, statusNote: undefined }
      : conversation,
  );
}
