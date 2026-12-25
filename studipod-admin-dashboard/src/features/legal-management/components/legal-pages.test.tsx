import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import { toasts } from '@tests/support/email-settings/test-utils';
import type * as ApiModule from '../api';
import type { LegalApi } from '../api/contract';
import {
  createMockLegalApi,
  MOCK_LEGAL_CODE,
} from '@tests/fixtures/legal-management/mock-legal-api';
import { applyToolbar } from '../lib/toolbar';
import { LegalEditorPage } from './legal-editor-page';
import { LegalListPage } from './legal-list-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/legal',
}));
vi.mock('@/components/ui/toast', async () => ({
  notify: (await import('@tests/support/email-settings/test-utils')).toasts,
}));

let api: LegalApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadLegalApi: () => Promise.resolve(api),
}));

// Page tests render the whole screen with the query cache; allow for a busy machine.
vi.setConfig({ testTimeout: 15_000 });

const MANAGE = ['legal.view', 'legal.manage'];

beforeEach(() => {
  Object.values(toasts).forEach((fn) => fn.mockReset());
  push.mockReset();
  api = createMockLegalApi({ latencyMs: 0 });
  signInWith(MANAGE);
});

const openEditor = async (key = 'terms') => {
  renderWithQueries(<LegalEditorPage documentKey={key} />);
  return (await screen.findByLabelText('Text')) as HTMLTextAreaElement;
};

const typeCode = (code: string) =>
  fireEvent.paste(screen.getByLabelText('Digit 1 of 6'), {
    clipboardData: { getData: () => code },
  });

describe('LegalListPage', () => {
  it('lists every document with its status, version and who edited it', async () => {
    renderWithQueries(<LegalListPage />);
    const terms = await screen.findByRole('link', { name: /Terms of service/ });
    expect(within(terms).getByText('Published')).toBeTruthy();
    expect(within(terms).getByText(/Version 1, published 1 Nov 2026/)).toBeTruthy();
    expect(within(terms).getByText('Starting text, not edited yet')).toBeTruthy();
    expect(terms.getAttribute('href')).toBe('/legal/terms');
    expect(screen.getAllByRole('link', { name: /policy|guidelines|Terms/ })).toHaveLength(5);
  });

  it('shows unpublished changes and who made them', async () => {
    const detail = await api.get('privacy');
    await api.saveDraft('privacy', {
      title: 'Privacy policy',
      body: 'New text.',
      revision: detail.draft.revision,
    });
    renderWithQueries(<LegalListPage />);
    const privacy = await screen.findByRole('link', { name: /Privacy policy/ });
    expect(within(privacy).getByText('Unpublished changes')).toBeTruthy();
    expect(within(privacy).getByText(/by Amara Obi/)).toBeTruthy();
  });

  it('needs legal.view', async () => {
    signInWith(['admins.view']);
    renderWithQueries(<LegalListPage />);
    expect(await screen.findByText('You don’t have access to this page')).toBeTruthy();
  });
});

describe('LegalEditorPage', () => {
  it('edits with the toolbar, previews and saves the draft', async () => {
    const text = await openEditor();
    fireEvent.change(text, { target: { value: 'Be kind' } });
    text.setSelectionRange(0, 7);
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(text.value).toBe('**Be kind**');
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('Be kind').tagName).toBe('STRONG');
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Draft saved' }),
      ),
    );
    expect((await api.get('terms')).draft.body).toBe('**Be kind**');
    expect(await screen.findByText('Draft saved. Publish it when it’s ready.')).toBeTruthy();
  });

  it('shows markup in the preview as text', async () => {
    const text = await openEditor();
    fireEvent.change(text, { target: { value: '<img src=x onerror="alert(1)">' } });
    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('<img src=x onerror="alert(1)">')).toBeTruthy();
    expect(preview.querySelector('img')).toBeNull();
  });

  it('checks the title and size before saving', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Enter a title.')).toBeTruthy();
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it('publishes with the emailed code and lets users know', async () => {
    const detail = await api.get('terms');
    await api.saveDraft('terms', {
      title: 'Terms of service',
      body: 'Version two.',
      revision: detail.draft.revision,
    });
    await openEditor();
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Publish version 2?')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('What changed (optional)'), {
      target: { value: 'Clearer refunds section' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Let users know/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter the code we emailed you')).toBeTruthy();

    typeCode('000000');
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 2' }));
    expect(await screen.findByText(/That code is incorrect/)).toBeTruthy();

    typeCode(MOCK_LEGAL_CODE);
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 2' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Terms of service published' }),
      ),
    );
    const published = await api.version('terms', 2);
    expect(published).toMatchObject({ note: 'Clearer refunds section', usersNotified: true });
    expect(await screen.findByText('Candidates read this text now.')).toBeTruthy();
  });

  it('offers "Let users know" only for the Terms and Privacy policy', async () => {
    const detail = await api.get('cookies');
    await api.saveDraft('cookies', {
      title: 'Cookie policy',
      body: 'New.',
      revision: detail.draft.revision,
    });
    await openEditor('cookies');
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Publish version 2?')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Let users know/ })).toBeNull();
  });

  it('restores an older version into the draft from the history', async () => {
    let detail = await api.get('terms');
    detail = await api.saveDraft('terms', {
      title: 'Terms of service',
      body: 'Two.',
      revision: detail.draft.revision,
    });
    const challenge = await api.startPublish('terms', { revision: detail.draft.revision });
    await api.confirmPublish(challenge.challengeId, MOCK_LEGAL_CODE);

    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Version history' }));
    const drawer = await screen.findByRole('dialog', { name: 'Version history' });
    expect(await within(drawer).findByText('Live now')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: /Version 1/ }));
    expect(await within(drawer).findByText(/finalising the Terms of service/)).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Restore into the draft' }));
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Restore into the draft' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Version 1 is in the draft' }),
      ),
    );
    expect((await api.get('terms')).draft).toMatchObject({ restoredFrom: 1 });
    expect(await screen.findByText(/Restored from version 1/)).toBeTruthy();
  });

  it('pages through a long history', async () => {
    let detail = await api.get('privacy');
    for (let round = 2; round <= 12; round += 1) {
      detail = await api.saveDraft('privacy', {
        title: 'Privacy policy',
        body: `Round ${round}.`,
        revision: detail.draft.revision,
      });
      const challenge = await api.startPublish('privacy', { revision: detail.draft.revision });
      detail = await api.confirmPublish(challenge.challengeId, MOCK_LEGAL_CODE);
    }
    await openEditor('privacy');
    fireEvent.click(screen.getByRole('button', { name: 'Version history' }));
    const drawer = await screen.findByRole('dialog', { name: 'Version history' });
    expect(await within(drawer).findByText('Page 1 of 2')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Older' }));
    expect(await within(drawer).findByText('Page 2 of 2')).toBeTruthy();
    expect(await within(drawer).findByRole('button', { name: /by StudiPod/ })).toBeTruthy();
  });

  it('is read-only without legal.manage', async () => {
    signInWith(['legal.view']);
    const text = await openEditor();
    expect(text.readOnly).toBe(true);
    expect(screen.getByText('You can look but not change')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(screen.queryByRole('toolbar', { name: 'Formatting' })).toBeNull();
  });

  it('asks before leaving with unsaved changes', async () => {
    const text = await openEditor();
    fireEvent.change(text, { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Back to Legal documents' }));
    expect(await screen.findByText('Leave without saving?')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(push).toHaveBeenCalledWith('/legal');
  });

  it('says when someone else saved the draft meanwhile', async () => {
    const text = await openEditor();
    const detail = await api.get('terms');
    await api.saveDraft('terms', {
      title: 'Terms of service',
      body: 'Theirs.',
      revision: detail.draft.revision,
    });
    fireEvent.change(text, { target: { value: 'Mine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Someone else saved this draft')).toBeTruthy();
  });
});

describe('applyToolbar', () => {
  it('adds and removes headings and list marks line by line', () => {
    const value = 'One\nTwo';
    const heading = applyToolbar('heading', value, { start: 0, end: 7 });
    expect(heading.value).toBe('## One\n## Two');
    expect(applyToolbar('heading', heading.value, { start: 0, end: 13 }).value).toBe(value);
    expect(applyToolbar('list', value, { start: 5, end: 5 }).value).toBe('One\n- Two');
  });

  it('wraps a link around the selection and selects the address', () => {
    const edit = applyToolbar('link', 'Read this', { start: 5, end: 9 });
    expect(edit.value).toBe('Read [this](https://)');
    expect(edit.value.slice(edit.selection.start, edit.selection.end)).toBe('https://');
    expect(applyToolbar('italic', 'x', { start: 1, end: 1 }).value).toBe('x_italic text_');
  });
});
