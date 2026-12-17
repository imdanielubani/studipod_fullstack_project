import { comparePoolRank, type PoolRank } from './matching-pool.service';

const rank = (id: string, changes: Partial<PoolRank> = {}): PoolRank & { id: string } => ({
  id,
  exact: true,
  shared: 1,
  onPrimary: false,
  finishedAt: new Date('2026-10-01T00:00:00.000Z'),
  ...changes,
});

describe('comparePoolRank (the order before the pool limit)', () => {
  it('keeps people sharing more exams, then the primary exam, ahead of newer people', () => {
    const newest = new Date('2026-12-01T00:00:00.000Z');
    const people = [
      rank('related', { exact: false, shared: 0, finishedAt: newest }),
      rank('other-newest', { finishedAt: newest }),
      rank('primary', { onPrimary: true }),
      rank('three', { shared: 3, onPrimary: true }),
      rank('two', { shared: 2 }),
    ];

    const order = [...people].sort(comparePoolRank).map((person) => person.id);

    expect(order).toEqual(['three', 'two', 'primary', 'other-newest', 'related']);
  });

  it('falls back to the newest among equals', () => {
    const older = rank('older');
    const newer = rank('newer', { finishedAt: new Date('2026-11-01T00:00:00.000Z') });

    expect([older, newer].sort(comparePoolRank).map((person) => person.id)).toEqual([
      'newer',
      'older',
    ]);
  });
});
