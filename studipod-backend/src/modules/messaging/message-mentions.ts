// @mentions in study group chats. The composer inserts "@Full Name" and sends the person's id
// in `mentions`; the API keeps a mention only when that person is in the group (not the
// sender) and "@Full Name" really is in the text, so what people read and who is told always
// agree. Stored in `message_mentions`; the mentioned people get "mentioned you" instead of
// the plain group message notice, even in a muted group.

/** At most this many people per message. */
export const MAX_MENTIONS = 10;

export interface MentionCandidate {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
}

/** "Sarah Okafor" from the stored names (single spaces, trimmed). */
export function mentionName(person: Pick<MentionCandidate, 'firstName' | 'lastName'>): string {
  return [person.firstName, person.lastName]
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .join(' ');
}

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Whether the text names this person as "@Full Name": case doesn't matter, and the name must
 * not run on into another word ("@Sarah Okafors" is not Sarah Okafor).
 */
export function mentionsName(text: string, name: string): boolean {
  if (!name) return false;
  const haystack = text.toLocaleLowerCase('en-GB');
  const needle = `@${name.toLocaleLowerCase('en-GB')}`;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    const next = haystack.charAt(at + needle.length);
    if (!next || !LETTER_OR_DIGIT.test(next)) return true;
    from = at + 1;
  }
}

/**
 * The ids to store as mentions: asked for, in the group (`members`), not the sender, and named
 * in the text. In the order asked, without repeats, at most {@link MAX_MENTIONS}.
 */
export function pickMentions(
  text: string,
  requested: readonly string[],
  members: readonly MentionCandidate[],
  senderId: string,
): string[] {
  const byId = new Map(members.map((member) => [member.id, member]));
  const picked: string[] = [];
  for (const id of requested) {
    if (picked.length >= MAX_MENTIONS) break;
    if (id === senderId || picked.includes(id)) continue;
    const member = byId.get(id);
    if (member && mentionsName(text, mentionName(member))) picked.push(id);
  }
  return picked;
}

/** What {@link mentionTargets} reads: the chat's members with their names. */
export interface MentionMembersSource {
  readonly conversationMember: {
    findMany(args: {
      where: { conversationId: string };
      select: { user: { select: { id: true; firstName: true; lastName: true } } };
    }): Promise<{ user: MentionCandidate }[]>;
  };
}

/** The people of this group chat that the text really mentions (see {@link pickMentions}). */
export async function mentionTargets(
  prisma: MentionMembersSource,
  conversationId: string,
  text: string,
  requested: readonly string[] | undefined,
  senderId: string,
): Promise<string[]> {
  if (!requested?.length || !text.includes('@')) return [];
  const rows = await prisma.conversationMember.findMany({
    where: { conversationId },
    select: { user: { select: { id: true, firstName: true, lastName: true } } },
  });
  return pickMentions(
    text,
    requested,
    rows.map((row) => row.user),
    senderId,
  );
}
