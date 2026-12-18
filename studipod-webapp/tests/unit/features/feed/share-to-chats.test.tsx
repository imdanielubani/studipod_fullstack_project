import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as MessagesApiModule from '@/features/messaging/api';
import type { ConversationView, MessagesApi, MessageView } from '@/features/messaging/api';
import { messages } from '@/i18n/messages';

// Sending Feed posts to chats with the API: every Messages call goes to this fake.
const send = vi.fn();

vi.mock('@/features/messaging/api', async (importOriginal) => {
  const actual = await importOriginal<typeof MessagesApiModule>();
  return {
    ...actual,
    loadMessagesApi: () => Promise.resolve({ send } as unknown as MessagesApi),
  };
});

const { toShareChats, sendToChats } =
  await import('@/features/feed/components/post/share-recipients');
const { LiveSharedPostCard, LiveSharedProfileCard, TextBodyWithPost } =
  await import('@/features/messaging/components/feed-chat-parts');
const { useSessionStore } = await import('@/stores/session-store');
const { mapMessages, mapConversations } = await import('@/features/messaging/lib/message-mapper');
const { previewOf } = await import('@/features/messaging/lib/sample-messages');

const AT = '2026-12-18T10:00:00.000Z';

function conversation(overrides: Partial<ConversationView>): ConversationView {
  return {
    id: 'c-1',
    kind: 'direct',
    partner: null,
    group: null,
    lastMessage: null,
    unreadCount: 0,
    isMarkedUnread: false,
    isMuted: false,
    isArchived: false,
    isNewPartner: false,
    canMessage: true,
    cantMessageReason: null,
    request: null,
    updatedAt: AT,
    ...overrides,
  };
}

const person = (id: string, fullName: string, profession: string | null = 'Medical doctor') => ({
  id,
  fullName,
  firstName: fullName.split(' ')[0]!,
  initials: fullName
    .split(' ')
    .map((part) => part[0])
    .join(''),
  avatarUrl: null,
  profession,
  city: null,
  presence: null,
});

const group = (id: string, name: string, status: 'active' | 'suspended' = 'active') => ({
  id,
  name,
  initials: name.slice(0, 2).toUpperCase(),
  memberCount: 5,
  myRole: 'member' as const,
  status,
});

const card = {
  id: 'post-1',
  isAvailable: true,
  kind: 'post' as const,
  author: { id: 'u-chidi', fullName: 'Chidi Okafor', initials: 'CO', avatarUrl: null },
  text: 'Doppler summary for Thursday',
  imageUrl: 'https://files.test/feed/cover.webp?signed=1',
  isVideo: false,
  mediaCount: 2,
};

const profileCard = {
  id: 'u-chidi',
  isAvailable: true,
  fullName: 'Chidi Okafor',
  initials: 'CO',
  avatarUrl: null,
  exam: 'Final FRCA',
  isPartner: true,
  isMe: false,
};

function message(overrides: Partial<MessageView>): MessageView {
  return {
    id: 'm-1',
    fromMe: true,
    text: '',
    attachment: null,
    sharedPost: card,
    at: AT,
    status: 'sent',
    isRemoved: false,
    isDeleted: false,
    editedAt: null,
    replyTo: null,
    reactions: [],
    ...overrides,
  };
}

const renderIntl = (ui: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );

beforeEach(() => send.mockReset());

describe('toShareChats', () => {
  it('offers partners A to Z, then active groups, and leaves out chats you can’t write in', () => {
    const chats = toShareChats([
      conversation({ id: 'c-zoe', partner: person('u-zoe', 'Zoe Adams') }),
      conversation({ id: 'c-ama', partner: person('u-ama', 'Ama Boateng', null) }),
      conversation({
        id: 'c-req',
        partner: person('u-req', 'Rita Request'),
        request: { fromMe: true },
      }),
      conversation({ id: 'c-old', partner: person('u-old', 'Former Partner'), canMessage: false }),
      conversation({ id: 'c-g1', kind: 'group', group: group('g-1', 'Physics evenings') }),
      conversation({
        id: 'c-g2',
        kind: 'group',
        group: group('g-2', 'Suspended group', 'suspended'),
      }),
    ]);

    expect(chats.map((chat) => [chat.id, chat.kind])).toEqual([
      ['c-ama', 'partner'],
      ['c-zoe', 'partner'],
      ['c-g1', 'group'],
    ]);
    expect(chats[0]).toMatchObject({ personId: 'u-ama', profession: null, name: 'Ama Boateng' });
  });
});

describe('sendToChats', () => {
  const chats = toShareChats([
    conversation({ id: 'c-ama', partner: person('u-ama', 'Ama Boateng') }),
    conversation({ id: 'c-g1', kind: 'group', group: group('g-1', 'Physics evenings') }),
  ]);

  it('sends the post with the note to each chat', async () => {
    send.mockResolvedValue(message({}));

    const result = await sendToChats({ type: 'post', id: 'post-1' }, chats, '  Worth a look ');

    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenNthCalledWith(1, 'c-ama', 'Worth a look', { sharedPostId: 'post-1' });
    expect(send).toHaveBeenNthCalledWith(2, 'c-g1', 'Worth a look', { sharedPostId: 'post-1' });
    expect(result.sent).toHaveLength(2);
    expect(result.failed).toHaveLength(0);
  });

  it('keeps going when one chat fails, and says which', async () => {
    send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(message({}));

    const result = await sendToChats({ type: 'reel', id: 'reel-1' }, chats, '');

    expect(send).toHaveBeenNthCalledWith(2, 'c-g1', '', { sharedPostId: 'reel-1' });
    expect(result.failed.map((chat) => chat.id)).toEqual(['c-ama']);
    expect(result.sent.map((chat) => chat.id)).toEqual(['c-g1']);
  });

  it('sends a profile as a card, with the note as its text', async () => {
    send.mockResolvedValue(message({ sharedPost: null, sharedProfile: profileCard }));

    await sendToChats({ type: 'profile', id: 'u-chidi' }, chats, '  Meet Chidi ');

    expect(send).toHaveBeenNthCalledWith(1, 'c-ama', 'Meet Chidi', { sharedProfileId: 'u-chidi' });
    expect(send).toHaveBeenNthCalledWith(2, 'c-g1', 'Meet Chidi', { sharedProfileId: 'u-chidi' });
  });

  it('sends your own profile with your account id and no note', async () => {
    useSessionStore.setState({ session: { candidate: { id: 'u-me' } } } as never);
    send.mockResolvedValue(message({ sharedPost: null }));

    await sendToChats({ type: 'profile', id: 'me' }, chats.slice(0, 1), '');

    expect(send).toHaveBeenCalledWith('c-ama', '', { sharedProfileId: 'u-me' });
    useSessionStore.setState({ session: null } as never);
  });
});

describe('shared posts in chats', () => {
  it('carries the card into the thread and says "Shared a post" in the list', () => {
    const [item] = mapMessages([message({})], [], 'u-ama');
    expect(item).toMatchObject({ sharedPost: { postId: 'post-1', card } });

    const [listed] = mapConversations(
      [
        conversation({
          partner: person('u-ama', 'Ama Boateng'),
          lastMessage: {
            id: 'm-1',
            text: '',
            at: AT,
            fromMe: true,
            status: 'sent',
            isDeleted: false,
            attachment: null,
            isSharedPost: true,
          },
        }),
      ],
      [],
      new Set(),
    );
    expect(previewOf(listed!)).toEqual({ kind: 'sharedPost', by: 'me' });
  });

  it('shows the post as the reader may see it, and links to it', () => {
    renderIntl(<LiveSharedPostCard card={card} />);

    expect(screen.getByRole('article', { name: 'Post by Chidi Okafor' })).toBeTruthy();
    expect(screen.getByText('Doppler summary for Thursday')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'View Chidi Okafor’s post' }).getAttribute('href'),
    ).toBe('/feed/posts/post-1');
  });

  it('shows the author’s profile photo, or their initials without one', () => {
    const photo = 'https://cdn.example.com/avatars/chidi.webp';
    const { container, unmount } = renderIntl(
      <LiveSharedPostCard card={{ ...card, author: { ...card.author!, avatarUrl: photo } }} />,
    );
    expect(container.querySelector(`img[src="${photo}"]`)).toBeTruthy();
    unmount();

    const { container: plain } = renderIntl(<LiveSharedPostCard card={card} />);
    expect(plain.querySelector('img[aria-hidden]')).toBeNull();
    expect(plain.textContent).toContain(card.author!.initials);
  });

  it('opens a reel on the Reels page', () => {
    renderIntl(<LiveSharedPostCard card={{ ...card, kind: 'reel', isVideo: true }} />);

    expect(
      screen.getByRole('link', { name: 'Watch Chidi Okafor’s reel' }).getAttribute('href'),
    ).toBe('/feed/reels?reel=post-1');
  });

  it('says when the post isn’t available to the reader', () => {
    renderIntl(
      <LiveSharedPostCard
        card={{ ...card, isAvailable: false, kind: null, author: null, text: null }}
      />,
    );

    expect(screen.getByText('This post isn’t available any more.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('shared profiles in chats', () => {
  it('carries the card into the thread and says "Shared a profile" in the list', () => {
    const [item] = mapMessages(
      [message({ sharedPost: null, sharedProfile: profileCard })],
      [],
      'u-ama',
    );
    expect(item).toMatchObject({ sharedProfile: profileCard });
    expect(item).not.toHaveProperty('sharedPost');

    const [listed] = mapConversations(
      [
        conversation({
          partner: person('u-ama', 'Ama Boateng'),
          lastMessage: {
            id: 'm-1',
            text: '',
            at: AT,
            fromMe: false,
            status: null,
            isDeleted: false,
            attachment: null,
            isSharedProfile: true,
          },
        }),
      ],
      [],
      new Set(),
    );
    expect(previewOf(listed!)).toEqual({ kind: 'sharedProfile', by: 'other' });
  });

  it('shows the note, not "Shared a profile", when one was written', () => {
    const [listed] = mapConversations(
      [
        conversation({
          partner: person('u-ama', 'Ama Boateng'),
          lastMessage: {
            id: 'm-1',
            text: 'Study with Chidi',
            at: AT,
            fromMe: true,
            status: 'sent',
            isDeleted: false,
            attachment: null,
            isSharedProfile: true,
          },
        }),
      ],
      [],
      new Set(),
    );
    expect(previewOf(listed!)).toEqual({ kind: 'text', by: 'me', text: 'Study with Chidi' });
  });

  it('shows their name, exam and a link to their profile', () => {
    renderIntl(<LiveSharedProfileCard card={profileCard} />);

    expect(screen.getByRole('article', { name: 'Profile of Chidi Okafor' })).toBeTruthy();
    expect(screen.getByText('Chidi Okafor')).toBeTruthy();
    expect(screen.getByText('Study partner · Final FRCA')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'View Chidi Okafor’s profile' }).getAttribute('href'),
    ).toBe('/people/u-chidi');
  });

  it('shows their photo when they have one', () => {
    const { container } = renderIntl(
      <LiveSharedProfileCard
        card={{ ...profileCard, avatarUrl: 'https://files.test/u-chidi.webp', isPartner: false }}
      />,
    );

    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'https://files.test/u-chidi.webp',
    );
    expect(screen.getByText('Final FRCA')).toBeTruthy();
  });

  it('opens your own profile page for your own card', () => {
    renderIntl(<LiveSharedProfileCard card={{ ...profileCard, isPartner: false, isMe: true }} />);

    expect(screen.getByRole('article', { name: 'Your profile' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View your profile' }).getAttribute('href')).toBe(
      '/profile',
    );
  });

  it('says when the profile isn’t available to the reader', () => {
    renderIntl(
      <LiveSharedProfileCard
        card={{
          ...profileCard,
          isAvailable: false,
          fullName: null,
          initials: null,
          exam: '',
          isPartner: false,
        }}
      />,
    );

    expect(screen.getByText('This profile isn’t available any more.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.body.textContent).not.toContain('—');
  });

  it('puts the card above the note in the message', () => {
    renderIntl(
      <TextBodyWithPost post={undefined} profile={profileCard} isMine>
        <p>Study with Chidi</p>
      </TextBodyWithPost>,
    );

    const card = screen.getByRole('article', { name: 'Profile of Chidi Okafor' });
    const note = screen.getByText('Study with Chidi');
    expect(card.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
