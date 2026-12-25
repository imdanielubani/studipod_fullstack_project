import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { ModerationApi } from '../../api/contract';
import { createMockModerationApi } from '@tests/fixtures/moderation-management/mock-moderation-api';
import { BlocksPage } from '../blocks/blocks-page';
import { HistoryPage } from './history-page';

let api: ModerationApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadModerationApi: () => Promise.resolve(api),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('@/components/ui/toast', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notify: toast,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/moderation/history',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  api = createMockModerationApi({ latencyMs: 0 });
  signInWith(['moderation.view', 'moderation.manage']);
});

describe('HistoryPage', () => {
  it('lists decisions newest first and filters by kind', async () => {
    renderWithQueries(<HistoryPage />);
    const table = await screen.findByRole('table', { name: 'Decisions' });
    expect(within(table).getAllByRole('row')).toHaveLength(9);
    expect(screen.getByText('2 appeals waiting')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Decision:/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Suspended' }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Decisions' })).getAllByRole('row'),
      ).toHaveLength(2),
    );
  });

  it('answers an appeal only with a choice and a reason', async () => {
    renderWithQueries(<HistoryPage />);
    await screen.findByRole('table', { name: 'Decisions' });
    fireEvent.click(screen.getByRole('tab', { name: /^Appeals/ }));
    fireEvent.click((await screen.findAllByRole('button', { name: /APL-104/ }))[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Choose what to do.')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Keep the decision/ }));
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'The messages came from their usual device.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Decision kept' }),
      ),
    );
  });

  it('shows that the decider can’t answer their own appeal', async () => {
    renderWithQueries(<HistoryPage />);
    await screen.findByRole('table', { name: 'Decisions' });
    fireEvent.click(screen.getByRole('tab', { name: /^Appeals/ }));
    fireEvent.click((await screen.findAllByRole('button', { name: /APL-103/ }))[0]!);
    expect(await screen.findByText('Someone else answers this appeal')).toBeTruthy();
  });
});

describe('BlocksPage', () => {
  it('opens a report about someone blocked by several people', async () => {
    renderWithQueries(<BlocksPage />);
    const table = await screen.findByRole('table', {
      name: 'People blocked by several candidates',
    });
    const row = within(table)
      .getAllByRole('row')
      .find((candidate) => within(candidate).queryByText('Viktor Sand'))!;
    fireEvent.click(within(row).getByRole('button', { name: 'Actions for Viktor Sand' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Open a report' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open report' }));
    expect(await within(dialog).findByText('Choose a reason.')).toBeTruthy();

    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Reason' }), {
      target: { value: 'offensive' },
    });
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Blocked by four partners this month.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open report' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: expect.stringMatching(/^RPT-\d+ opened$/) }),
      ),
    );
  });
});
