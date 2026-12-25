import { ApiError } from '@/services/http/api-error';

import {
  HELP_ERROR_CODES as CODES,
  HELP_ICON_LABELS,
  HELP_LIMITS,
  type HelpApi,
  type HelpArticleDetail,
  type HelpArticleStatus,
  type HelpArticleSummary,
  type HelpFeedbackStats,
  type HelpOverview,
  type HelpTopic,
  type HelpVersionDetail,
} from './contract';

const LATENCY_MS = 250;
const ADMIN_NAME = 'Amara Obi';
const MAX_BODY_BYTES = 100 * 1024;
const STARTED_AT = '2026-11-01T09:00:00.000Z';
/** The sample has no candidates, so nobody has answered "Was this helpful?". */
const NO_FEEDBACK: HelpFeedbackStats = {
  helpful: 0,
  notHelpful: 0,
  total: 0,
  helpfulPercent: null,
};

type MockTopic = Omit<HelpTopic, 'articleCount' | 'publishedCount'>;
type MockVersion = Omit<HelpVersionDetail, 'isCurrent'>;
type MockArticle = {
  id: string;
  slug: string;
  topicId: string;
  position: number;
  isListed: boolean;
  related: string[];
  draft: HelpArticleDetail['draft'];
  draftUpdatedAt: string;
  draftUpdatedBy: string | null;
  published: HelpArticleDetail['published'];
  versions: MockVersion[];
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (status: number, code: string, message: string) =>
  new ApiError({ status, code, message });
const bytesOf = (text: string) => new TextEncoder().encode(text).length;
const slugOf = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'article';

const SAMPLE_TOPICS: ReadonlyArray<[string, string, string, string]> = [
  ['getting-started', 'Getting started', 'Your profile and how matching works.', 'user'],
  ['sessions', 'Sessions & bookings', 'Booking, rescheduling and cancelling.', 'calendar'],
  ['video', 'Video room', 'What to know about video sessions today.', 'video'],
];

const SAMPLE_ARTICLES: ReadonlyArray<[string, string, string, string, string]> = [
  [
    'getting-started',
    'set-up-profile',
    'Set up your profile',
    'What partners see, and how to complete it…',
    '## What partners see\n\nYour full name, profession, educational level and exams. Your email is never shown.',
  ],
  [
    'getting-started',
    'how-matching-works',
    'How matching works',
    'Why a candidate is suggested to you…',
    '## What we compare\n\nMatching starts with your exams.',
  ],
  [
    'sessions',
    'cancel-reschedule',
    'Cancel or reschedule',
    'Change a booked session from Sessions…',
    '## From Sessions\n\nOpen the session in Sessions and choose **Reschedule** or **Cancel**.',
  ],
  [
    'video',
    'video-pause',
    'Video sessions are not available yet',
    'Video rooms aren’t part of StudiPod yet…',
    '## Meeting your partner\n\nAgree with your partner in Messages how you’ll meet.',
  ],
];

function seed(): { topics: MockTopic[]; articles: MockArticle[] } {
  const topics = SAMPLE_TOPICS.map(([key, title, description, icon], position) => ({
    id: `topic-${key}`,
    key,
    title,
    description,
    icon,
    position,
    visible: true,
  }));
  const articles = SAMPLE_ARTICLES.map(([topicKey, slug, title, summary, body], index) => {
    const version: MockVersion = {
      version: 1,
      title,
      summary,
      body,
      publishedAt: STARTED_AT,
      publishedBy: null,
    };
    return {
      id: `article-${slug}`,
      slug,
      topicId: `topic-${topicKey}`,
      position: index,
      isListed: true,
      related: [],
      draft: { title, summary, body, revision: 1, restoredFrom: null },
      draftUpdatedAt: STARTED_AT,
      draftUpdatedBy: null,
      published: { ...version },
      versions: [version],
    };
  });
  return { topics, articles };
}

function statusOf(article: MockArticle): HelpArticleStatus {
  const live = article.published;
  if (!live) return 'draft';
  const { title, summary, body } = article.draft;
  return live.title === title && live.summary === summary && live.body === body
    ? 'published'
    : 'changes';
}

/** Sample Help centre for development with NEXT_PUBLIC_AUTH_MOCK=true (kept in memory). */
export function createMockHelpApi({
  latencyMs = LATENCY_MS,
}: { latencyMs?: number } = {}): HelpApi {
  let { topics, articles } = seed();
  let ids = 0;
  const nextId = (kind: string) => `${kind}-new-${(ids += 1)}`;

  const findTopic = (id: string) => {
    const topic = topics.find((item) => item.id === id);
    if (!topic) throw fail(404, CODES.notFound, 'We couldn’t find this topic.');
    return topic;
  };
  const findArticle = (id: string) => {
    const article = articles.find((item) => item.id === id);
    if (!article) throw fail(404, CODES.notFound, 'We couldn’t find this article.');
    return article;
  };
  const inTopic = (topicId: string) =>
    articles.filter((item) => item.topicId === topicId).sort((a, b) => a.position - b.position);
  const summary = (article: MockArticle): HelpArticleSummary => ({
    id: article.id,
    slug: article.slug,
    topicId: article.topicId,
    position: article.position,
    isListed: article.isListed,
    title: article.draft.title,
    status: statusOf(article),
    publishedVersion: article.published?.version ?? null,
    publishedAt: article.published?.publishedAt ?? null,
    publishedBy: article.published?.publishedBy ?? null,
    draftUpdatedAt: article.draftUpdatedAt,
    draftUpdatedBy: article.draftUpdatedBy,
  });
  const topicView = (topic: MockTopic): HelpTopic => {
    const own = inTopic(topic.id);
    return {
      ...topic,
      articleCount: own.length,
      publishedCount: own.filter((item) => item.published).length,
    };
  };
  const detail = (article: MockArticle): HelpArticleDetail => {
    const topic = findTopic(article.topicId);
    return {
      ...summary(article),
      topic: { id: topic.id, key: topic.key, title: topic.title },
      related: [...article.related],
      draft: { ...article.draft },
      published: article.published ? { ...article.published } : null,
      maxBodyBytes: MAX_BODY_BYTES,
    };
  };
  const overview = (): HelpOverview => ({
    topics: [...topics]
      .sort((a, b) => a.position - b.position)
      .map((topic) => ({
        ...topicView(topic),
        articles: inTopic(topic.id).map((article) => ({
          ...summary(article),
          feedback: NO_FEEDBACK,
        })),
      })),
    icons: Object.keys(HELP_ICON_LABELS),
  });
  const replace = (next: MockArticle) => {
    articles = articles.map((item) => (item.id === next.id ? next : item));
    return detail(next);
  };
  const sameIds = (given: string[], current: { id: string }[]) =>
    given.length === current.length && current.every((item) => given.includes(item.id));

  return {
    async overview() {
      await wait(latencyMs);
      return overview();
    },
    async createTopic(input) {
      await wait(latencyMs);
      const key = slugOf(input.title);
      if (topics.some((topic) => topic.key === key)) {
        throw fail(409, CODES.keyTaken, 'Another topic already uses this address.');
      }
      const topic: MockTopic = {
        id: nextId('topic'),
        key,
        ...input,
        position: topics.length,
        visible: true,
      };
      topics = [...topics, topic];
      return topicView(topic);
    },
    async updateTopic(id, changes) {
      await wait(latencyMs);
      const next = { ...findTopic(id), ...changes };
      topics = topics.map((topic) => (topic.id === id ? next : topic));
      return topicView(next);
    },
    async deleteTopic(id) {
      await wait(latencyMs);
      findTopic(id);
      if (inTopic(id).length > 0) {
        throw fail(409, CODES.topicNotEmpty, 'Move or delete this topic’s articles first.');
      }
      topics = topics.filter((topic) => topic.id !== id);
    },
    async reorderTopics(order) {
      await wait(latencyMs);
      if (!sameIds(order, topics)) throw fail(409, CODES.orderMismatch, 'The list changed.');
      topics = topics.map((topic) => ({ ...topic, position: order.indexOf(topic.id) }));
      return overview();
    },
    async reorderArticles(topicId, order) {
      await wait(latencyMs);
      if (!sameIds(order, inTopic(topicId))) {
        throw fail(409, CODES.orderMismatch, 'The list changed.');
      }
      articles = articles.map((item) =>
        item.topicId === topicId ? { ...item, position: order.indexOf(item.id) } : item,
      );
      return inTopic(topicId).map(summary);
    },
    async createArticle(input) {
      await wait(latencyMs);
      findTopic(input.topicId);
      const base = slugOf(input.title);
      let slug = base;
      for (let n = 2; articles.some((item) => item.slug === slug); n += 1) slug = `${base}-${n}`;
      const article: MockArticle = {
        id: nextId('article'),
        slug,
        topicId: input.topicId,
        position: inTopic(input.topicId).length,
        isListed: true,
        related: [],
        draft: {
          title: input.title,
          summary: input.summary,
          body: '',
          revision: 1,
          restoredFrom: null,
        },
        draftUpdatedAt: new Date().toISOString(),
        draftUpdatedBy: ADMIN_NAME,
        published: null,
        versions: [],
      };
      articles = [...articles, article];
      return detail(article);
    },
    async getArticle(id) {
      await wait(latencyMs);
      return detail(findArticle(id));
    },
    async updateArticle(id, changes) {
      await wait(latencyMs);
      const current = findArticle(id);
      if (changes.slug && articles.some((item) => item.slug === changes.slug && item.id !== id)) {
        throw fail(409, CODES.slugTaken, 'Another article already uses this address.');
      }
      const moving = changes.topicId !== undefined && changes.topicId !== current.topicId;
      if (moving) findTopic(changes.topicId!);
      return replace({
        ...current,
        ...(moving
          ? { topicId: changes.topicId!, position: inTopic(changes.topicId!).length }
          : {}),
        ...(changes.slug ? { slug: changes.slug } : {}),
        ...(changes.isListed !== undefined ? { isListed: changes.isListed } : {}),
        ...(changes.related ? { related: [...changes.related] } : {}),
      });
    },
    async deleteArticle(id) {
      await wait(latencyMs);
      findArticle(id);
      articles = articles.filter((item) => item.id !== id);
    },
    async saveDraft(id, input) {
      await wait(latencyMs);
      const current = findArticle(id);
      if (input.revision !== current.draft.revision) {
        throw fail(409, CODES.draftChanged, 'Someone else changed this draft.');
      }
      if (bytesOf(input.body) > MAX_BODY_BYTES) {
        throw fail(413, CODES.tooLarge, 'This article is too long.');
      }
      return replace({
        ...current,
        draft: {
          title: input.title,
          summary: input.summary,
          body: input.body,
          revision: current.draft.revision + 1,
          restoredFrom: current.draft.restoredFrom,
        },
        draftUpdatedAt: new Date().toISOString(),
        draftUpdatedBy: ADMIN_NAME,
      });
    },
    async publish(id, revision) {
      await wait(latencyMs);
      const current = findArticle(id);
      if (revision !== current.draft.revision) {
        throw fail(409, CODES.draftChanged, 'Someone else changed this draft.');
      }
      if (statusOf(current) === 'published') {
        throw fail(409, CODES.nothingToPublish, 'Candidates already read this text.');
      }
      if (!current.draft.summary.trim() || !current.draft.body.trim()) {
        throw fail(409, CODES.incomplete, 'Add a summary and the text before publishing.');
      }
      const version: MockVersion = {
        version: (current.versions[0]?.version ?? 0) + 1,
        title: current.draft.title,
        summary: current.draft.summary,
        body: current.draft.body,
        publishedAt: new Date().toISOString(),
        publishedBy: ADMIN_NAME,
      };
      return replace({
        ...current,
        draft: { ...current.draft, restoredFrom: null },
        published: { ...version },
        versions: [version, ...current.versions],
      });
    },
    async unpublish(id) {
      await wait(latencyMs);
      const current = findArticle(id);
      if (!current.published) throw fail(409, CODES.notPublished, 'This article isn’t published.');
      return replace({ ...current, published: null });
    },
    async versions(id, page) {
      await wait(latencyMs);
      const current = findArticle(id);
      const size = HELP_LIMITS.pageSize;
      return {
        items: current.versions.slice((page - 1) * size, page * size).map((version) => ({
          version: version.version,
          title: version.title,
          publishedAt: version.publishedAt,
          publishedBy: version.publishedBy,
          isCurrent: version.version === current.published?.version,
        })),
        total: current.versions.length,
        page,
        pageSize: size,
      };
    },
    async version(id, number) {
      await wait(latencyMs);
      const current = findArticle(id);
      const found = current.versions.find((version) => version.version === number);
      if (!found) throw fail(404, CODES.notFound, 'We couldn’t find this version.');
      return { ...found, isCurrent: found.version === current.published?.version };
    },
    async restore(id, number, revision) {
      await wait(latencyMs);
      const current = findArticle(id);
      const found = current.versions.find((version) => version.version === number);
      if (!found) throw fail(404, CODES.notFound, 'We couldn’t find this version.');
      if (revision !== current.draft.revision) {
        throw fail(409, CODES.draftChanged, 'Someone else changed this draft.');
      }
      return replace({
        ...current,
        draft: {
          title: found.title,
          summary: found.summary,
          body: found.body,
          revision: current.draft.revision + 1,
          restoredFrom: found.version,
        },
        draftUpdatedAt: new Date().toISOString(),
        draftUpdatedBy: ADMIN_NAME,
      });
    },
    async feedback(id, page) {
      await wait(latencyMs);
      findArticle(id);
      return {
        ...NO_FEEDBACK,
        comments: { items: [], total: 0, page, pageSize: HELP_LIMITS.feedbackPageSize },
      };
    },
  };
}
