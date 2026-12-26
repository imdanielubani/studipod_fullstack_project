import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HelpApi, HelpArticle, HelpFeedbackInput, HelpTopic } from '@/features/help/api';
import { createHttpHelpApi, HELP_ENDPOINTS } from '@/features/help/api/http-help-api';
import { createMockHelpApi } from '../../../support/mocks/help/mock-help-api';
import {
  HelpArticleView,
  HelpHome,
  HelpTopicView,
} from '@/features/settings/components/help/help-views';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { setDateFormat } from '@/lib/utilities/date-preferences';

const api = vi.hoisted(() => ({ current: null as HelpApi | null }));
vi.mock('@/features/help/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadHelpApi: () => Promise.resolve(api.current),
}));
vi.mock('@/features/settings/api', () => ({
  loadSupportApi: () =>
    Promise.resolve({ summary: vi.fn(async () => ({ unread: 0 })), listTickets: vi.fn() }),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/help',
}));

const TOPICS: HelpTopic[] = [
  {
    key: 'groups',
    title: 'Study groups',
    description: 'Joining and leaving groups.',
    icon: 'groups',
    articles: [
      {
        slug: 'leave-a-group',
        title: 'Leave a group',
        summary: 'Step out any time…',
        isListed: true,
      },
      {
        slug: 'group-rules',
        title: 'Group rules',
        summary: 'What every group agrees to…',
        isListed: false,
      },
    ],
  },
];

const ARTICLE: HelpArticle = {
  slug: 'leave-a-group',
  title: 'Leave a group',
  summary: 'Step out any time…',
  body: '## From the group\n\nOpen the group and choose **Leave group**.',
  topic: { key: 'groups', title: 'Study groups', icon: 'groups' },
  publishedAt: '2026-12-20T09:00:00.000Z',
  readMinutes: 1,
  related: [{ slug: 'group-rules', title: 'Group rules' }],
};

function fakeApi(overrides: Partial<HelpApi> = {}): HelpApi {
  return {
    topics: vi.fn(async () => TOPICS),
    article: vi.fn(async (slug: string) => {
      if (slug !== ARTICLE.slug) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' });
      }
      return ARTICLE;
    }),
    search: vi.fn(async (query: string) => ({
      query,
      total: 1,
      items: [
        {
          slug: ARTICLE.slug,
          title: ARTICLE.title,
          summary: ARTICLE.summary,
          topic: ARTICLE.topic,
        },
      ],
    })),
    feedback: vi.fn(async () => ({ helpful: null, comment: null, answeredAt: null })),
    sendFeedback: vi.fn(async (_slug: string, input: HelpFeedbackInput) => ({
      helpful: input.helpful,
      comment: input.comment ?? null,
      answeredAt: '2026-12-25T09:00:00.000Z',
    })),
    ...overrides,
  };
}

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

// The hooks try once more after a failure (about a second later).
vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  api.current = fakeApi();
});

afterEach(() => {
  setDateFormat('weekday');
  vi.unstubAllGlobals();
});

describe('Help home from the server', () => {
  it('lists the server’s topics and only their listed articles', async () => {
    renderWithProviders(<HelpHome query="" />);
    const topic = await screen.findByRole('region', { name: 'Study groups' });
    expect(within(topic).getByRole('link', { name: 'Leave a group' }).getAttribute('href')).toBe(
      '/help/articles/leave-a-group',
    );
    expect(within(topic).queryByRole('link', { name: 'Group rules' })).toBeNull();
    expect(screen.queryByText('Why did my video session pause?')).toBeNull();
  });

  it('says so when loading fails, and tries again', async () => {
    const topics = vi
      .fn<HelpApi['topics']>()
      .mockRejectedValueOnce(new ApiError({ status: 500, code: 'INTERNAL', message: 'boom' }))
      .mockRejectedValueOnce(new ApiError({ status: 500, code: 'INTERNAL', message: 'boom' }))
      .mockResolvedValue(TOPICS);
    api.current = fakeApi({ topics });
    renderWithProviders(<HelpHome query="" />);
    expect(await screen.findByText('We couldn’t load help', {}, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Study groups' })).toBeTruthy();
    // One automatic retry, then Try again.
    expect(topics).toHaveBeenCalledTimes(3);
  });

  it('says so when nothing is published', async () => {
    api.current = fakeApi({ topics: vi.fn(async () => []) });
    renderWithProviders(<HelpHome query="" />);
    expect(await screen.findByText('No help articles yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Contact support' })).toBeTruthy();
  });

  it('searches on the server', async () => {
    renderWithProviders(<HelpHome query="leave group" />);
    expect(await screen.findByText('1 result')).toBeTruthy();
    expect(screen.getByText('Study groups · Step out any time…')).toBeTruthy();
    expect(api.current?.search).toHaveBeenCalledWith('leave group');
  });

  it('doesn’t search for a single character', async () => {
    renderWithProviders(<HelpHome query="a" />);
    expect(await screen.findByText('Type at least 2 characters to search.')).toBeTruthy();
    expect(api.current?.search).not.toHaveBeenCalled();
  });
});

describe('Help topic and article from the server', () => {
  it('lists every article in a topic, listed or not', async () => {
    renderWithProviders(<HelpTopicView topicKey="groups" />);
    expect(await screen.findByRole('link', { name: /Group rules/ })).toBeTruthy();
    expect(screen.getByText('Joining and leaving groups.')).toBeTruthy();
  });

  it('says so for a topic that isn’t there', async () => {
    renderWithProviders(<HelpTopicView topicKey="billing" />);
    expect(await screen.findByText('This topic isn’t available')).toBeTruthy();
  });

  it('shows the article’s Markdown, date in the chosen format and related articles', async () => {
    setDateFormat('numeric');
    renderWithProviders(<HelpArticleView slug="leave-a-group" />);
    const article = await screen.findByRole('article', { name: 'Leave a group' });
    expect(within(article).getByRole('heading', { name: 'From the group' })).toBeTruthy();
    expect(within(article).getByText('Leave group').tagName).toBe('STRONG');
    expect(within(article).getByText('Updated 20/12/2026 · 1 min read')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Group rules' }).getAttribute('href')).toBe(
      '/help/articles/group-rules',
    );
  });

  it('never runs markup from an article', async () => {
    api.current = fakeApi({
      article: vi.fn(async () => ({
        ...ARTICLE,
        body: '<img src=x onerror="alert(1)"><script>alert(2)</script> [tap](javascript:alert(3))',
      })),
    });
    renderWithProviders(<HelpArticleView slug="leave-a-group" />);
    const article = await screen.findByRole('article', { name: 'Leave a group' });
    expect(article.querySelector('img')).toBeNull();
    expect(article.querySelector('script')).toBeNull();
    expect(article.querySelector('a[href^="javascript"]')).toBeNull();
    expect(within(article).getByText(/<img src=x onerror/)).toBeTruthy();
  });

  it('says so for an article that isn’t published', async () => {
    renderWithProviders(<HelpArticleView slug="gone" />);
    expect(await screen.findByText('This article isn’t available')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Help' }).getAttribute('href')).toBe('/help');
  });

  it('offers Try again when an article can’t be loaded', async () => {
    api.current = fakeApi({
      article: vi.fn(async () => {
        throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' });
      }),
    });
    renderWithProviders(<HelpArticleView slug="leave-a-group" />);
    expect(await screen.findByText('We couldn’t load help', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Help API', () => {
  it('reads the public routes and checks the answers', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      Response.json({ data: { query: 'leave', items: [], total: 0 } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const http = createHttpHelpApi('https://api.example.test/api/v1');
    await expect(http.search('leave')).resolves.toEqual({ query: 'leave', items: [], total: 0 });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.example.test/api/v1/help/search?q=leave&limit=20',
    );
    expect(HELP_ENDPOINTS.topics).toBe('/help/topics');
    expect(HELP_ENDPOINTS.article('a b')).toBe('/help/articles/a%20b');
  });

  it('turns a malformed answer into an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: [{ key: 1 }] })),
    );
    await expect(createHttpHelpApi('https://api.example.test').topics()).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it('keeps the fixed articles in sample mode', async () => {
    const sample = createMockHelpApi({ latencyMs: 0 });
    const topics = await sample.topics();
    expect(topics.map((topic) => topic.key)).toContain('billing');
    const article = await sample.article('video-pause');
    expect(article.title).toBe('Why did my video session pause?');
    expect(article.body).toContain('## ');
    await expect(sample.article('missing')).rejects.toMatchObject({ status: 404 });
    expect((await sample.search('video minutes')).total).toBe(3);
  });
});
