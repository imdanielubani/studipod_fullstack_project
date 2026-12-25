import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import { toasts } from '@tests/support/email-settings/test-utils';
import type * as ApiModule from '../api';
import type { HelpApi } from '../api/contract';
import { createMockHelpApi } from '@tests/fixtures/help-centre-management/mock-help-api';
import { ArticleEditorPage } from './article-editor-page';
import { HelpCentrePage } from './help-centre-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/support/help-centre',
}));
vi.mock('@/components/ui/toast', async () => ({
  notify: (await import('@tests/support/email-settings/test-utils')).toasts,
}));

let api: HelpApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadHelpApi: () => Promise.resolve(api),
}));

vi.setConfig({ testTimeout: 15_000 });

const MANAGE = ['help.view', 'help.manage'];
const PROFILE = 'article-set-up-profile';

beforeEach(() => {
  Object.values(toasts).forEach((fn) => fn.mockReset());
  push.mockReset();
  api = createMockHelpApi({ latencyMs: 0 });
  signInWith(MANAGE);
});

const topicTitles = async () => (await api.overview()).topics.map((topic) => topic.title);

const openEditor = async (id = PROFILE) => {
  renderWithQueries(<ArticleEditorPage articleId={id} />);
  return (await screen.findByLabelText('Text')) as HTMLTextAreaElement;
};

describe('HelpCentrePage', () => {
  it('lists topics with their articles, status, editor and published date', async () => {
    renderWithQueries(<HelpCentrePage />);
    const topic = await screen.findByRole('region', { name: 'Getting started' });
    const link = within(topic).getByRole('link', { name: /Set up your profile/ });
    expect(link.getAttribute('href')).toBe(`/support/help-centre/articles/${PROFILE}`);
    expect(within(link).getByText('Published')).toBeTruthy();
    expect(within(link).getByText(/Version 1, published 1 Nov 2026/)).toBeTruthy();
    expect(within(link).getByText('Starting text, not edited yet')).toBeTruthy();
    expect(screen.getAllByRole('region')).toHaveLength(3);
  });

  it('moves a topic down with its button', async () => {
    renderWithQueries(<HelpCentrePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Move Getting started down' }));
    await waitFor(async () =>
      expect(await topicTitles()).toEqual(['Sessions & bookings', 'Getting started', 'Video room']),
    );
    expect(screen.getByRole('button', { name: 'Move Getting started up' })).toBeTruthy();
  });

  it('moves an article within its topic', async () => {
    renderWithQueries(<HelpCentrePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Move How matching works up' }));
    await waitFor(async () => {
      const [first] = (await api.overview()).topics;
      expect(first?.articles.map((article) => article.title)).toEqual([
        'How matching works',
        'Set up your profile',
      ]);
    });
  });

  it('hides a topic from candidates', async () => {
    renderWithQueries(<HelpCentrePage />);
    const topic = await screen.findByRole('region', { name: 'Video room' });
    fireEvent.click(within(topic).getByRole('button', { name: 'Hide' }));
    expect(await within(topic).findByText('Hidden from candidates')).toBeTruthy();
    expect(toasts.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Video room is hidden' }),
    );
  });

  it('adds a topic', async () => {
    renderWithQueries(<HelpCentrePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'New topic' }));
    const dialog = await screen.findByRole('dialog', { name: 'New topic' });
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Groups' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add topic' }));
    expect(await screen.findByRole('region', { name: 'Groups' })).toBeTruthy();
    expect(await topicTitles()).toContain('Groups');
  });

  it('starts a new article as a draft and opens it', async () => {
    renderWithQueries(<HelpCentrePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'New article' }));
    const dialog = await screen.findByRole('dialog', { name: 'New article' });
    fireEvent.change(within(dialog).getByLabelText('Title'), {
      target: { value: 'Leave a group' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start draft' }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith('/support/help-centre/articles/article-new-1'),
    );
    expect((await api.getArticle('article-new-1')).status).toBe('draft');
  });

  it('shows the list without changes for help.view only', async () => {
    signInWith(['help.view']);
    renderWithQueries(<HelpCentrePage />);
    expect(await screen.findByRole('region', { name: 'Getting started' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New article' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
  });

  it('needs help.view', async () => {
    signInWith(['tickets.view']);
    renderWithQueries(<HelpCentrePage />);
    expect(await screen.findByText('You don’t have access to this page')).toBeTruthy();
  });
});

describe('ArticleEditorPage', () => {
  it('edits with the toolbar, previews and saves the draft', async () => {
    const text = await openEditor();
    fireEvent.change(text, { target: { value: 'Add a photo' } });
    text.setSelectionRange(0, 11);
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(text.value).toBe('**Add a photo**');
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('Add a photo').tagName).toBe('STRONG');
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Draft saved' }),
      ),
    );
    const saved = await api.getArticle(PROFILE);
    expect(saved.draft.body).toBe('**Add a photo**');
    expect(saved.status).toBe('changes');
    expect(saved.published?.body).not.toBe('**Add a photo**');
  });

  it('publishes the saved draft', async () => {
    const detail = await api.getArticle(PROFILE);
    await api.saveDraft(PROFILE, {
      title: detail.draft.title,
      summary: detail.draft.summary,
      body: '## New\n\nUpdated text.',
      revision: detail.draft.revision,
    });
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Published',
          description: 'Candidates now read version 2.',
        }),
      ),
    );
    const published = await api.getArticle(PROFILE);
    expect(published.published?.body).toBe('## New\n\nUpdated text.');
    expect(published.status).toBe('published');
  });

  it('unpublishes after confirming', async () => {
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Unpublish this article?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));
    await waitFor(async () => expect((await api.getArticle(PROFILE)).published).toBeNull());
  });

  it('shows markup in the preview as text, never as HTML', async () => {
    const text = await openEditor();
    fireEvent.change(text, {
      target: { value: '<img src=x onerror="alert(1)"> [link](javascript:alert(1))' },
    });
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(preview.querySelector('img')).toBeNull();
    expect(preview.querySelector('script')).toBeNull();
    expect(preview.querySelector('a[href^="javascript"]')).toBeNull();
    expect(within(preview).getByText(/<img src=x onerror="alert\(1\)">/)).toBeTruthy();
  });

  it('checks the title before saving', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Enter a title.')).toBeTruthy();
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it('says when someone else saved the draft first', async () => {
    const text = await openEditor();
    const detail = await api.getArticle(PROFILE);
    await api.saveDraft(PROFILE, {
      title: detail.draft.title,
      summary: detail.draft.summary,
      body: 'Their text.',
      revision: detail.draft.revision,
    });
    fireEvent.change(text, { target: { value: 'My text.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Someone else saved this draft')).toBeTruthy();
  });

  it('is read-only without help.manage', async () => {
    signInWith(['help.view']);
    const text = await openEditor();
    expect(text.readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.getByText('You can look but not change')).toBeTruthy();
  });

  it('says when the article doesn’t exist', async () => {
    renderWithQueries(<ArticleEditorPage articleId="missing" />);
    expect(await screen.findByText('We couldn’t find this article')).toBeTruthy();
  });
});

describe('Was this helpful? answers', () => {
  it('shows each article’s answers and sorts by them', async () => {
    const overview = await api.overview();
    const [first] = overview.topics;
    const answered = {
      ...overview,
      topics: [
        {
          ...first!,
          articles: first!.articles.map((article, index) => ({
            ...article,
            feedback:
              index === 1
                ? { helpful: 9, notHelpful: 1, total: 10, helpfulPercent: 90 }
                : article.feedback,
          })),
        },
        ...overview.topics.slice(1),
      ],
    };
    api = { ...api, overview: async () => answered };
    renderWithQueries(<HelpCentrePage />);
    const topic = await screen.findByRole('region', { name: first!.title });
    expect(within(topic).getByText('90% found it helpful · 10 answers')).toBeTruthy();
    fireEvent.change(within(topic).getByLabelText('Sort articles'), {
      target: { value: 'most-helpful' },
    });
    const links = within(topic).getAllByRole('link');
    expect(links[0]!.textContent).toContain(first!.articles[1]!.title);
    const article = first!.articles[0]!.title;
    expect(within(topic).queryByRole('button', { name: `Move ${article} up` })).toBeNull();
  });

  it('shows the counts and comments on the article page', async () => {
    api = {
      ...api,
      feedback: async () => ({
        helpful: 3,
        notHelpful: 1,
        total: 4,
        helpfulPercent: 75,
        comments: {
          items: [
            {
              id: 'c1',
              comment: 'Nothing about refunds.',
              author: 'Grace Hopper',
              answeredAt: '2026-12-20T09:00:00.000Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
        },
      }),
    };
    await openEditor();
    const panel = await screen.findByRole('region', { name: 'Was this helpful?' });
    expect(await within(panel).findByText('Nothing about refunds.')).toBeTruthy();
    expect(within(panel).getByText(/Grace Hopper/)).toBeTruthy();
    expect(within(panel).getByText('75%')).toBeTruthy();
    expect(within(panel).getByText('75% found it helpful · 4 answers')).toBeTruthy();
  });
});
