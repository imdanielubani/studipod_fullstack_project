import type { ConversationView, MessagesPerson, MessageView } from '@/features/messaging/api';

export const NOW = new Date('2026-12-12T15:00:00.000Z');

/** The partner in `conversationView()`. */
export const SARAH_PERSON: MessagesPerson = {
  id: 'u-sarah',
  fullName: 'Sarah Kingsley',
  firstName: 'Sarah',
  initials: 'SK',
  avatarUrl: null,
  profession: 'Anaesthetics trainee',
  city: 'Leeds',
  presence: null,
};

export function conversationView(parts: Partial<ConversationView> = {}): ConversationView {
  return {
    id: 'c-1',
    kind: 'direct',
    partner: SARAH_PERSON,
    group: null,
    lastMessage: {
      id: 'm-2',
      text: 'See you at seven',
      at: '2026-12-12T14:00:00.000Z',
      fromMe: false,
      status: null,
      isDeleted: false,
      attachment: null,
    },
    unreadCount: 1,
    isMarkedUnread: false,
    isMuted: false,
    isArchived: false,
    isNewPartner: false,
    canMessage: true,
    cantMessageReason: null,
    request: null,
    updatedAt: '2026-12-12T14:00:00.000Z',
    ...parts,
  };
}

export function messageView(parts: Partial<MessageView> = {}): MessageView {
  return {
    id: 'm-1',
    fromMe: true,
    text: 'Shall we practise tonight?',
    attachment: null,
    at: '2026-12-12T13:00:00.000Z',
    status: 'seen',
    isRemoved: false,
    isDeleted: false,
    editedAt: null,
    replyTo: null,
    reactions: [],
    ...parts,
  };
}
