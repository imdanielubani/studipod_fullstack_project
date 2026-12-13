/** The pair as stored in conversations: lower id first (same order as partnerships). */
export function conversationPair(firstId: string, secondId: string): [string, string] {
  return firstId < secondId ? [firstId, secondId] : [secondId, firstId];
}

/** The two people of a one-to-one conversation. A study group's chat has none. */
export interface ConversationPairColumns {
  readonly userAId: string | null;
  readonly userBId: string | null;
}

/** Narrows a conversation to a one-to-one one (both people set). */
export function isDirect<T extends ConversationPairColumns>(
  conversation: T,
): conversation is T & { readonly userAId: string; readonly userBId: string } {
  return conversation.userAId !== null && conversation.userBId !== null;
}

/** The other person in a one-to-one conversation. */
export function otherMember(
  conversation: { userAId: string; userBId: string },
  userId: string,
): string {
  return conversation.userAId === userId ? conversation.userBId : conversation.userAId;
}
