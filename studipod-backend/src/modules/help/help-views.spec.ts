import { HELP_SEED_ARTICLES, HELP_SEED_TOPICS } from './help-seed';
import {
  articleDetail,
  articleRank,
  articleStatus,
  rankArticles,
  readMinutes,
  slugify,
  uniqueSlug,
  type ArticleRow,
  type TopicRow,
} from './help-views';

const AT = new Date('2026-12-20T09:00:00.000Z');

const topic: TopicRow = {
  id: 'topic-1',
  key: 'sessions',
  title: 'Sessions & bookings',
  description: '',
  icon: 'calendar',
  position: 0,
  visible: true,
};

function article(overrides: Partial<ArticleRow> = {}): ArticleRow {
  return {
    id: 'article-1',
    slug: 'cancel-reschedule',
    topicId: topic.id,
    position: 0,
    isListed: true,
    relatedSlugs: [],
    draftTitle: 'Cancel or reschedule',
    draftSummary: 'Change a booked session…',
    draftBody: '## From Sessions\n\nChoose Reschedule.',
    draftRevision: 1,
    draftUpdatedAt: AT,
    draftRestoredFrom: null,
    draftUpdatedBy: null,
    publishedVersion: 1,
    publishedTitle: 'Cancel or reschedule',
    publishedSummary: 'Change a booked session…',
    publishedBody: '## From Sessions\n\nChoose Reschedule.',
    publishedAt: AT,
    publishedBy: { firstName: 'Ada', lastName: 'Lovelace' },
    ...overrides,
  };
}

describe('articleStatus', () => {
  it('is draft when unpublished, published when the same, changes when the draft differs', () => {
    expect(articleStatus(article({ publishedVersion: null }))).toBe('draft');
    expect(articleStatus(article())).toBe('published');
    expect(articleStatus(article({ draftBody: 'New text' }))).toBe('changes');
    expect(articleStatus(article({ draftSummary: 'New summary' }))).toBe('changes');
  });
});

describe('articleDetail', () => {
  it('shows the published text with full names, or null when unpublished', () => {
    const detail = articleDetail(article(), topic);
    expect(detail.published).toMatchObject({ version: 1, publishedBy: 'Ada Lovelace' });
    expect(detail.topic).toEqual({ id: 'topic-1', key: 'sessions', title: 'Sessions & bookings' });
    expect(detail.maxBodyBytes).toBe(100 * 1024);
    const draft = articleDetail(
      article({ publishedVersion: null, publishedAt: null, publishedBody: null }),
      topic,
    );
    expect(draft.published).toBeNull();
    expect(draft.status).toBe('draft');
  });
});

describe('slugs', () => {
  it('makes addresses from titles, without accents or punctuation', () => {
    expect(slugify('Cancel or reschedule?')).toBe('cancel-or-reschedule');
    expect(slugify('Café & crème')).toBe('cafe-creme');
    expect(slugify('!!!')).toBe('article');
    expect(slugify('a'.repeat(100))).toHaveLength(80);
  });

  it('adds a number when the address is taken', () => {
    expect(uniqueSlug('exams', new Set(), 80)).toBe('exams');
    expect(uniqueSlug('exams', new Set(['exams', 'exams-2']), 80)).toBe('exams-3');
  });
});

describe('readMinutes', () => {
  it('counts 200 words a minute, at least 1', () => {
    expect(readMinutes('')).toBe(1);
    expect(readMinutes('word '.repeat(450))).toBe(3);
  });
});

describe('search ranking', () => {
  const rows = [
    {
      slug: 'a',
      title: 'Fix camera or microphone',
      summary: 'Let your browser…',
      body: 'Allow access.',
    },
    {
      slug: 'b',
      title: 'Cancel or reschedule',
      summary: 'Change a booked session',
      body: 'Camera.',
    },
    { slug: 'c', title: 'Camera', summary: '', body: '' },
    { slug: 'd', title: 'Delete your account', summary: 'Gone in 30 days', body: '' },
  ];

  it('needs every word, ignores case and accents, and ranks titles first', () => {
    expect(rankArticles(rows, 'camera').map((row) => row.slug)).toEqual(['c', 'a', 'b']);
    expect(rankArticles(rows, 'CAMÉRA access').map((row) => row.slug)).toEqual(['a']);
    expect(rankArticles(rows, 'booked').map((row) => row.slug)).toEqual(['b']);
    expect(rankArticles(rows, 'zebra')).toEqual([]);
    expect(articleRank(rows[0]!, '   ')).toBeNull();
  });
});

describe('the starting content', () => {
  it('has unique topics and slugs, real related articles and no long dashes', () => {
    const slugs = new Set(HELP_SEED_ARTICLES.map((a) => a.slug));
    const keys = new Set(HELP_SEED_TOPICS.map((t) => t.key));
    expect(slugs.size).toBe(HELP_SEED_ARTICLES.length);
    expect(keys.size).toBe(HELP_SEED_TOPICS.length);
    for (const seeded of HELP_SEED_ARTICLES) {
      expect(keys.has(seeded.topic)).toBe(true);
      seeded.related.forEach((slug) => expect(slugs.has(slug)).toBe(true));
      expect(`${seeded.title}${seeded.summary}${seeded.body}`).not.toContain('—');
    }
  });

  it('says honestly that video rooms and paid plans are not available yet', () => {
    const text = (slug: string) => HELP_SEED_ARTICLES.find((a) => a.slug === slug)!.body;
    expect(text('video-pause')).toContain('aren’t part of StudiPod yet');
    expect(text('free-vs-plus')).toContain('Paid plans aren’t available yet');
    expect(text('get-invoice')).toContain('no payments, invoices or receipts');
  });
});
