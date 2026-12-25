import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { EmailSettingsApi } from '../api/contract';
import { createMockEmailSettingsApi } from '@tests/fixtures/email-settings/mock-email-settings-api';
import { toasts } from '@tests/support/email-settings/test-utils';
import { TemplateEditorPage } from './template-editor-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/email-templates/staff.sign-in-code',
}));
vi.mock('@/components/ui/toast', async () => ({
  notify: (await import('@tests/support/email-settings/test-utils')).toasts,
}));

let api: EmailSettingsApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadEmailSettingsApi: () => Promise.resolve(api),
}));

// Page tests render the whole screen with the query cache; allow for a busy machine.
vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  push.mockReset();
  Object.values(toasts).forEach((fn) => fn.mockReset());
  api = createMockEmailSettingsApi({ latencyMs: 0 });
  signInWith(['emails.view', 'emails.manage']);
});

const open = async (key = 'staff.sign-in-code') => {
  renderWithQueries(<TemplateEditorPage templateKey={key} />);
  return screen.findByLabelText('Heading', { exact: false });
};

describe('TemplateEditorPage', () => {
  it('shows every field and the rendered preview', async () => {
    const heading = await open();
    expect(heading).toHaveValue('Your sign-in code');
    expect(screen.getByLabelText('Subject')).toHaveValue(
      '{{code}} is your StudiPod Admin sign-in code',
    );
    expect(screen.getByLabelText('Label (optional)')).toHaveValue('StudiPod Admin');
    expect(
      await screen.findByText('042917 is your StudiPod Admin sign-in code', {}, { timeout: 3000 }),
    ).toBeTruthy();
    expect(screen.getByTitle('Email preview')).toHaveAttribute('sandbox', '');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('saves edited wording', async () => {
    const heading = await open();
    fireEvent.change(heading, { target: { value: 'Here is your code' } });
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(toasts.success).toHaveBeenCalled());
    expect(toasts.success.mock.calls[0]?.[0]).toMatchObject({ title: 'Email saved' });
    expect(await screen.findByText('Customised')).toBeTruthy();
    expect((await api.getTemplate('staff.sign-in-code')).customised).toBe(true);
  });

  it('flags a placeholder the email does not have and does not save', async () => {
    await open();
    const intro = screen.getByLabelText('Message (optional)');
    fireEvent.change(intro, { target: { value: 'Hello {{surname}}' } });
    expect(
      await screen.findByText(/\{\{surname\}\} isn’t a placeholder this email has/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(toasts.success).not.toHaveBeenCalled();
    expect((await api.getTemplate('staff.sign-in-code')).customised).toBe(false);
  });

  it('says when a required field is empty', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This can’t be empty.')).toBeTruthy();
  });

  it('inserts a placeholder at the cursor of the last field used', async () => {
    await open();
    const intro = screen.getByLabelText('Message (optional)') as HTMLTextAreaElement;
    fireEvent.change(intro, { target: { value: 'Hi there' } });
    intro.setSelectionRange(3, 3);
    fireEvent.focus(intro);
    fireEvent.click(screen.getByRole('button', { name: 'Insert First name placeholder' }));
    expect(intro).toHaveValue('Hi {{firstName}}there');
  });

  it('resets a customised email after confirming', async () => {
    const detail = await api.getTemplate('staff.sign-in-code');
    await api.saveTemplate('staff.sign-in-code', {
      ...Object.fromEntries(detail.fields.map((field) => [field.key, field.value])),
      heading: 'Changed',
    });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(await screen.findByText('Reset to the default wording?')).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Reset to default' });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByLabelText('Heading', { exact: false })).toHaveValue('Your sign-in code'),
    );
    expect(toasts.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Back to the default wording' }),
    );
  });

  it('sends a test email, then asks to wait when it is too soon', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Send test email' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Sent to daniel.ubani@studipod.com' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send test email' }));
    await waitFor(() =>
      expect(toasts.warning).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Too many test emails' }),
      ),
    );
  });

  it('is read-only without emails.manage', async () => {
    signInWith(['emails.view']);
    const heading = await open();
    expect(heading).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send test email' })).toBeNull();
    expect(screen.getByText('You can look but not change')).toBeTruthy();
  });

  it('says when the email does not exist', async () => {
    renderWithQueries(<TemplateEditorPage templateKey="staff.nope" />);
    expect(await screen.findByText('We couldn’t find this email')).toBeTruthy();
  });

  it('asks before leaving with unsaved changes', async () => {
    const heading = await open();
    fireEvent.change(heading, { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Back to Email templates' }));
    expect(await screen.findByText('Leave without saving?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(push).toHaveBeenCalledWith('/settings/email-templates');
  });
});
