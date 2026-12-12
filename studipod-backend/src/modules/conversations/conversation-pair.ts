/** The pair as stored in conversations: lower id first (same order as partnerships). */
export function conversationPair(firstId: string, secondId: string): [string, string] {
  return firstId < secondId ? [firstId, secondId] : [secondId, firstId];
}

/** The other person in a conversation. */
export function otherMember(
  conversation: { userAId: string; userBId: string },
  userId: string,
): string {
  return conversation.userAId === userId ? conversation.userBId : conversation.userAId;
}
