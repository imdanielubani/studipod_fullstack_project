import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { ModerationApi } from '../../api/contract';
import {
  MOCK_MODERATION_CODE,
  createMockModerationApi,
} from '@tests/fixtures/moderation-management/mock-moderation-api';
import { CasePage } from './case-page';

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
  usePathname: () => '/moderation/case_rpt-2059',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  api = createMockModerationApi({ latencyMs: 0 });
  signInWith(['moderation.view', 'moderation.manage', 'moderation.messages']);
});

function enterCode(dialog: HTMLElement) {
  const inputs = within(dialog).getAllByRole('textbox');
  MOCK_MODERATION_CODE.split('').forEach((digit, index) =>
    fireEvent.change(inputs[index]!, { target: { value: digit } }),
  );
}

describe('CasePage', () => {
  it('shows the report, hides message content and never names who reported it', async () => {
    renderWithQueries(<CasePage id="case_rpt-2059" />);
    expect(await screen.findByRole('heading', { name: 'RPT-2059', level: 1 })).toBeTruthy();
    expect(screen.getByText('3 reported messages')).toBeTruthy();
    expect(screen.getByText(/content hidden/)).toBeTruthy();
    expect(screen.getByText('2 people, not shown')).toBeTruthy();
    expect(screen.getByText('Message content is hidden')).toBeTruthy();
    expect(screen.queryByText(/I know when your exam is/)).toBeNull();
  });

  it('opens the reported messages with a reason and the emailed code, then ends access', async () => {
    renderWithQueries(<CasePage id="case_rpt-2059" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for access' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await within(dialog).findByText('Enter a reason before you continue.')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Checking the threats reported.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Enter the code we emailed you')).toBeTruthy();
    dialog = screen.getByRole('dialog');
    enterCode(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open messages' }));

    expect(await screen.findByText(/I know when your exam is/)).toBeTruthy();
    expect(screen.getByText('You’re reading private messages')).toBeTruthy();
    expect(screen.getByText(/left$/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'End access' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'End access' }));
    await waitFor(() => expect(screen.queryByText(/I know when your exam is/)).toBeNull());
    expect(toast.success).toHaveBeenCalledWith(expect.objectContaining({ title: 'Access ended' }));
  });

  it('tells administrators without moderation.messages they can’t open messages', async () => {
    signInWith(['moderation.view', 'moderation.manage']);
    renderWithQueries(<CasePage id="case_rpt-2059" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ask for access' }));
    expect(await screen.findByText('You can’t open private messages')).toBeTruthy();
  });

  it('saves a warning at once and asks for the code to suspend', async () => {
    renderWithQueries(<CasePage id="case_rpt-2057" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Decision' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    expect(await screen.findByText('Choose a decision.')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /Suspend account/ }));
    expect(screen.getByText('Signed out everywhere.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason (required)' }), {
      target: { value: 'Insults after a warning.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/to confirm suspending Yuki Kato/)).toBeTruthy();
    enterCode(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend account' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Yuki Kato is suspended' }),
      ),
    );
    expect(await screen.findByText('Account suspended')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Close report' }).length).toBeGreaterThan(0);
  });

  it('shows which study group a report came from, linking with groups.view', async () => {
    signInWith(['moderation.view', 'groups.view']);
    renderWithQueries(<CasePage id="case_rpt-2057" />);
    const link = await screen.findByRole('link', {
      name: 'AWS Solutions Architect weekend sprint',
    });
    expect(link).toHaveAttribute('href', expect.stringMatching(/^\/groups\//));
    expect(link.closest('p')?.textContent).toBe(
      'From study group AWS Solutions Architect weekend sprint',
    );
    expect(screen.getByText('1 report from its group chat')).toBeTruthy();
  });

  it('names the study group as plain text without groups.view', async () => {
    signInWith(['moderation.view']);
    renderWithQueries(<CasePage id="case_rpt-2057" />);
    expect(await screen.findByText('AWS Solutions Architect weekend sprint')).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'AWS Solutions Architect weekend sprint' }),
    ).toBeNull();
  });

  it('shows no study group for a private message report', async () => {
    renderWithQueries(<CasePage id="case_rpt-2059" />);
    await screen.findByRole('heading', { name: 'RPT-2059', level: 1 });
    expect(screen.queryByText(/From study group/)).toBeNull();
  });

  it('says when a report doesn’t exist', async () => {
    renderWithQueries(<CasePage id="case_missing" />);
    expect(await screen.findByText('We couldn’t find this report')).toBeTruthy();
  });

  it('lets a Super Admin send an escalated report back with advice', async () => {
    useSessionStore.setState((state) => ({
      ...state,
      administrator: { ...state.administrator!, roles: ['super-admin'] },
    }));
    renderWithQueries(<CasePage id="case_rpt-2047" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Escalation' }));
    expect(screen.getByText('Waiting for a Super Admin')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Send back' })[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Warn them and watch the next week.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'RPT-2047 sent back' }),
      ),
    );
  });
});

describe('CasePage block alerts', () => {
  it('lists each block with where and when, never who, and flags repeated blocks', async () => {
    renderWithQueries(<CasePage id="case_rpt-2061" />);
    expect(await screen.findByRole('heading', { name: 'RPT-2061', level: 1 })).toBeTruthy();
    expect(screen.getAllByText('Blocked by 3 people').length).toBeGreaterThan(0);
    expect(screen.getByText('Repeated blocks')).toBeTruthy();
    expect(screen.getByText(/3 or more different people within 30 days/)).toBeTruthy();
    expect(screen.getByText('Blocked by a candidate')).toBeTruthy();
    expect(screen.getByText('3 people, not shown')).toBeTruthy();
    expect(screen.getByText('Blocked from Discover')).toBeTruthy();
    expect(screen.getAllByText('Blocked from Messages')).toHaveLength(2);
    expect(screen.getByText(/^In their conversation/)).toBeTruthy();
    expect(screen.getByText(/^When deleting a message request/)).toBeTruthy();
    expect(screen.queryByText('Reported by')).toBeNull();
  });

  it('keeps a block that was unblocked later', async () => {
    renderWithQueries(<CasePage id="case_rpt-2062" />);
    expect(await screen.findByRole('heading', { name: 'RPT-2062', level: 1 })).toBeTruthy();
    expect(screen.getByText(/ · unblocked /)).toBeTruthy();
    expect(screen.queryByText('Repeated blocks')).toBeNull();
  });

  it('marks a block sent with a report, and shows both counts', async () => {
    renderWithQueries(<CasePage id="case_rpt-2060" />);
    expect(await screen.findByRole('heading', { name: 'RPT-2060', level: 1 })).toBeTruthy();
    expect(screen.getByText('Blocked from Find partners')).toBeTruthy();
    expect(screen.getByText(/^Sent with a report/)).toBeTruthy();
    expect(screen.getByText('Reported by')).toBeTruthy();
    // The person card's count and the report card's row.
    expect(screen.getAllByText('Blocked by')).toHaveLength(2);
  });

  it('shows block entries on the History tab without naming anyone', async () => {
    renderWithQueries(<CasePage id="case_rpt-2061" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'History' }));
    expect(await screen.findAllByText('A candidate blocked them')).toHaveLength(3);
    expect(screen.getByText('Raised to high for repeated blocks')).toBeTruthy();
    expect(
      screen.getByText('Newest first. People who reported or blocked aren’t named.'),
    ).toBeTruthy();
  });
});
