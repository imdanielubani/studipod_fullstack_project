import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { EmailSettingsApi } from '../api/contract';
import { createMockEmailSettingsApi } from '@tests/fixtures/email-settings/mock-email-settings-api';
import { toasts } from '@tests/support/email-settings/test-utils';
import { BrandingPage, checkImageFile } from './branding-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/email-templates/branding/candidate',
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
  Object.values(toasts).forEach((fn) => fn.mockReset());
  api = createMockEmailSettingsApi({ latencyMs: 0 });
  signInWith(['emails.view', 'emails.manage']);
});

const open = async () => {
  renderWithQueries(<BrandingPage audience="candidate" />);
  return screen.findByLabelText('Phone number');
};

describe('BrandingPage', () => {
  it('shows the saved branding and previews it', async () => {
    expect(await open()).toHaveValue('02013303366');
    expect(screen.getByLabelText('Support email')).toHaveValue('support@studipod.com');
    expect(screen.getByLabelText('Page')).toHaveValue('#2563eb');
    expect(screen.getByLabelText('Button link')).toHaveValue('http://localhost:3100/help/contact');
    expect(
      await screen.findByText('482913 is your StudiPod verification code', {}, { timeout: 3000 }),
    ).toBeTruthy();
  });

  it('checks colours as they are typed and saves a valid change', async () => {
    await open();
    const page = screen.getByLabelText('Page');
    fireEvent.change(page, { target: { value: 'blue' } });
    expect(await screen.findByText('Use a colour like #2563eb.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(toasts.warning).toHaveBeenCalled();

    fireEvent.change(page, { target: { value: '#7C3AED' } });
    expect(page).toHaveValue('#7c3aed');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Branding saved' }),
      ),
    );
    expect((await api.getBranding('candidate')).colors.page).toBe('#7c3aed');
  });

  it('needs a link for the button', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Button link'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Add the link the button opens.')).toBeTruthy();
  });

  it('adds and removes social links, at most one per platform', async () => {
    await open();
    expect(screen.getByText(/No social links yet/)).toBeTruthy();
    const add = screen.getByRole('button', { name: 'Add social link' });
    for (let index = 0; index < 7; index += 1) fireEvent.click(add);
    expect(add).toBeDisabled();
    expect(screen.getAllByLabelText('Platform')).toHaveLength(7);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Facebook' }));
    expect(screen.getAllByLabelText('Platform')).toHaveLength(6);
    expect(add).not.toBeDisabled();

    fireEvent.change(screen.getByLabelText('X link'), {
      target: { value: 'https://x.com/studipod' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // The other five links are still empty.
    expect((await screen.findAllByText('Add the link.')).length).toBe(5);
  });

  it('refuses images it can’t use before uploading', async () => {
    await open();
    const gif = new File(['x'], 'logo.gif', { type: 'image/gif' });
    const logo = screen.getByText('Logo').closest('div') as HTMLElement;
    const input = logo.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [gif] } });
    expect(await within(logo).findByRole('alert')).toHaveTextContent(
      'Use a PNG, JPG or WebP image.',
    );

    const png = new File(['x'], 'logo.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [png] } });
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Logo updated' }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Replace logo' })).toBeTruthy();
  });

  it('checks file type and size', async () => {
    expect(await checkImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }), 'logo')).toBe(
      'Use a PNG, JPG or WebP image.',
    );
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' });
    expect(await checkImageFile(big, 'banner')).toBe('Choose an image of 5 MB or less.');
  });

  it('is read-only without emails.manage', async () => {
    signInWith(['emails.view']);
    expect(await open()).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add social link' })).toBeNull();
  });
});
