import {
  MAX_MENTIONS,
  mentionName,
  mentionTargets,
  mentionsName,
  pickMentions,
} from './message-mentions';

const SARAH = { id: 'sarah', firstName: ' Sarah ', lastName: 'Okafor' };
const BEN = { id: 'ben', firstName: 'Ben', lastName: 'Taylor  Smith' };
const ME = { id: 'me', firstName: 'Chiamaka', lastName: 'Eze' };

describe('message mentions', () => {
  it('writes the full name from the stored names', () => {
    expect(mentionName(SARAH)).toBe('Sarah Okafor');
    expect(mentionName(BEN)).toBe('Ben Taylor Smith');
  });

  it('finds "@Full Name" in any case, but not inside a longer word', () => {
    expect(mentionsName('Thanks @sarah okafor!', 'Sarah Okafor')).toBe(true);
    expect(mentionsName('@Sarah Okafor', 'Sarah Okafor')).toBe(true);
    expect(mentionsName('@Sarah Okafors notes', 'Sarah Okafor')).toBe(false);
    expect(mentionsName('Sarah Okafor without the at', 'Sarah Okafor')).toBe(false);
    expect(mentionsName('@Sarah Okaforx and @Sarah Okafor.', 'Sarah Okafor')).toBe(true);
    expect(mentionsName('@', '')).toBe(false);
  });

  it('keeps only members named in the text, never the sender, in order, without repeats', () => {
    const text = '@Ben Taylor Smith and @Sarah Okafor, can you join? @Chiamaka Eze';
    expect(
      pickMentions(text, ['sarah', 'ben', 'sarah', 'me', 'stranger'], [SARAH, BEN, ME], 'me'),
    ).toEqual(['sarah', 'ben']);
    expect(pickMentions('Hello Sarah', ['sarah'], [SARAH], 'me')).toEqual([]);
  });

  it(`keeps at most ${MAX_MENTIONS} people`, () => {
    const members = Array.from({ length: 12 }, (_, i) => ({
      id: `u${i}`,
      firstName: 'Person',
      lastName: `Number${i}`,
    }));
    const text = members.map((m) => `@${mentionName(m)}`).join(' ');
    expect(
      pickMentions(
        text,
        members.map((m) => m.id),
        members,
        'me',
      ),
    ).toHaveLength(MAX_MENTIONS);
  });

  it('reads the chat members only when something could be a mention', async () => {
    const prisma = {
      conversationMember: {
        findMany: jest.fn(() => Promise.resolve([{ user: SARAH }, { user: ME }])),
      },
    };
    await expect(mentionTargets(prisma, 'c1', 'no at sign', ['sarah'], 'me')).resolves.toEqual([]);
    await expect(mentionTargets(prisma, 'c1', '@Sarah Okafor', undefined, 'me')).resolves.toEqual(
      [],
    );
    expect(prisma.conversationMember.findMany).not.toHaveBeenCalled();
    await expect(
      mentionTargets(prisma, 'c1', 'Hi @Sarah Okafor', ['sarah'], 'me'),
    ).resolves.toEqual(['sarah']);
  });
});
