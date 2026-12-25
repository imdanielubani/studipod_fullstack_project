import { libraryOrder, libraryWhere, pageOf, pageView } from './resource-library';

describe('resource library filters', () => {
  it('matches nothing extra without filters', () => {
    expect(libraryWhere({})).toEqual([]);
  });

  it('searches the title and description, ignoring case', () => {
    expect(libraryWhere({ search: '  sepsis ' })).toEqual([
      {
        OR: [
          { title: { contains: 'sepsis', mode: 'insensitive' } },
          { description: { contains: 'sepsis', mode: 'insensitive' } },
        ],
      },
    ]);
  });

  it('shows whole category resources under an exam, and exam ones under its category', () => {
    expect(libraryWhere({ examId: 'gb-plab-1' })).toEqual([
      { OR: [{ examId: 'gb-plab-1' }, { category: { exams: { some: { id: 'gb-plab-1' } } } }] },
    ]);
    expect(libraryWhere({ categoryId: 'health' })).toEqual([
      { OR: [{ categoryId: 'health' }, { exam: { groupId: 'health' } }] },
    ]);
  });

  it('filters Word and PowerPoint by both of their file types', () => {
    expect(libraryWhere({ kind: 'word' })).toEqual([{ fileType: { in: ['DOC', 'DOCX'] } }]);
    expect(libraryWhere({ kind: 'powerpoint' })).toEqual([{ fileType: { in: ['PPT', 'PPTX'] } }]);
    expect(libraryWhere({ kind: 'pdf' })).toEqual([{ fileType: { in: ['PDF'] } }]);
  });

  it('tells StudiPod team resources from community ones by the uploader', () => {
    expect(libraryWhere({ source: 'studipod' })).toEqual([{ uploaderId: null }]);
    expect(libraryWhere({ source: 'community' })).toEqual([{ uploaderId: { not: null } }]);
  });

  it('limits My exams to their exams and the categories of those exams', () => {
    expect(libraryWhere({ examIds: ['gb-plab-1'], categoryIdsOfExams: ['health'] })).toEqual([
      { OR: [{ examId: { in: ['gb-plab-1'] } }, { categoryId: { in: ['health'] } }] },
    ]);
    expect(libraryWhere({ examIds: [] })).toEqual([
      { OR: [{ examId: { in: [] } }, { categoryId: { in: [] } }] },
    ]);
  });

  it('sorts by newest or by downloads, with a stable tie break', () => {
    expect(libraryOrder('newest')).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(libraryOrder('downloads')[0]).toEqual({ downloadCount: 'desc' });
  });

  it('keeps pages within the limits', () => {
    expect(pageOf()).toEqual({ page: 1, pageSize: 20 });
    expect(pageOf(0, 500)).toEqual({ page: 1, pageSize: 50 });
    expect(pageView([1, 2], 2, 2, 5)).toEqual({
      items: [1, 2],
      page: 2,
      pageSize: 2,
      total: 5,
      totalPages: 3,
    });
    expect(pageView([], 1, 20, 0).totalPages).toBe(1);
  });
});
