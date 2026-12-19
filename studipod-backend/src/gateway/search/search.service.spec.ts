import { ApiException } from '../../common/exceptions/api.exception';
import type { PrismaService } from '../../database/prisma.service';
import type { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import type { GroupsService } from '../groups/groups.service';
import type { SearchChatsService } from './search-chats.service';
import type { SearchPeopleService } from './search-people.service';
import type { SearchPostsService } from './search-posts.service';
import { MATCH_RANK } from './search-match';
import { SearchService } from './search.service';
import type { RankedItem, SearchRequest } from './search.types';

const person = (id: string, title: string, rank: RankedItem['rank']): RankedItem => ({
  rank,
  item: { id, title, subtitle: null, initials: null, photoUrl: null },
});

function build(people: RankedItem[] = [], posts: RankedItem[] = []) {
  const seen: SearchRequest[] = [];
  const catalogue = {
    snapshot: jest.fn().mockResolvedValue({
      listDirectoryExams: () => [
        { id: 'b', name: 'Primary FRCA', organisation: 'RCoA', countryCode: 'GB' },
        { id: 'a', name: 'Final FRCA', organisation: 'RCoA', countryCode: 'GB' },
        { id: 'c', name: 'MRCP', organisation: 'Royal College', countryCode: 'GB' },
      ],
      countryName: () => 'United Kingdom',
      exam: () => null,
    }),
  };
  const prisma = {
    candidateOnboarding: {
      findUnique: jest.fn().mockResolvedValue({
        answers: { exam: { exams: [{ examId: 'a', month: null }] } },
      }),
    },
  };
  const service = new SearchService(
    prisma as unknown as PrismaService,
    catalogue as unknown as CatalogueStore,
    {} as GroupsService,
    {
      search: (request: SearchRequest) => {
        seen.push(request);
        return Promise.resolve(people);
      },
    } as unknown as SearchPeopleService,
    { search: () => Promise.resolve([]) } as unknown as SearchChatsService,
    { search: () => Promise.resolve(posts) } as unknown as SearchPostsService,
  );
  return { service, seen };
}

describe('SearchService', () => {
  it('ranks a section, cuts it to the limit and gives the next cursor', async () => {
    const { service, seen } = build([
      person('1', 'Ama Sarahson', MATCH_RANK.wordStarts),
      person('2', 'Sarah', MATCH_RANK.exact),
      person('3', 'Sarah Kelly', MATCH_RANK.startsWith),
    ]);
    const first = await service.search('me', { q: 'Sarah', types: ['people'], limit: 2 });
    expect(first.sections).toEqual([
      {
        type: 'people',
        items: [expect.objectContaining({ id: '2' }), expect.objectContaining({ id: '3' })],
        nextCursor: '2',
      },
    ]);
    expect(seen[0]).toMatchObject({ userId: 'me', words: ['sarah'], typedWords: ['sarah'] });
    const next = await service.search('me', {
      q: 'Sarah',
      types: ['people'],
      limit: 2,
      cursor: '2',
    });
    expect(next.sections[0]).toMatchObject({ items: [{ id: '1' }], nextCursor: null });
  });

  it('ranks posts, keeping newest first within a rank, and pages them', async () => {
    const { service } = build(
      [],
      [
        person('new', 'Anatomy flashcards for tonight', MATCH_RANK.startsWith),
        person('old', 'Anatomy', MATCH_RANK.exact),
        person('older', 'Anatomy notes', MATCH_RANK.startsWith),
      ],
    );
    const first = await service.search('me', { q: 'anatomy', types: ['posts'], limit: 2 });
    expect(first.sections[0]).toMatchObject({
      type: 'posts',
      items: [{ id: 'old' }, { id: 'new' }],
      nextCursor: '2',
    });
  });

  it('shows posts right after people, whatever order the types were asked in', async () => {
    const { service } = build();
    const result = await service.search('me', { q: 'sarah', types: ['posts', 'people'] });
    expect(result.sections.map((section) => section.type)).toEqual(['people', 'posts']);
  });

  it('refuses a cursor without exactly one section', async () => {
    const { service } = build();
    await expect(service.search('me', { q: 'sarah', cursor: '5' })).rejects.toBeInstanceOf(
      ApiException,
    );
  });

  it('lists the candidate’s own exams first, then by name or body', async () => {
    const { service } = build();
    const result = await service.search('me', { q: 'frca', types: ['exams'] });
    expect(result.sections[0]?.items.map((item) => [item.id, item.isMine])).toEqual([
      ['a', true],
      ['b', false],
    ]);
    expect(result.sections[0]?.items[0]?.subtitle).toBe('RCoA · United Kingdom');
    const byBody = await service.search('me', { q: 'royal', types: ['exams'] });
    expect(byBody.sections[0]?.items.map((item) => item.id)).toEqual(['c']);
  });

  it('keeps accents in the typed words for database filters', async () => {
    const { service, seen } = build();
    await service.search('me', { q: 'Chloé  chloé', types: ['people'] });
    expect(seen[0]).toMatchObject({ words: ['chloe'], typedWords: ['chloé'] });
  });
});
