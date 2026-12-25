import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { AuditApi } from '../api/contract';
import { createMockAuditApi } from '@tests/fixtures/audit-management/mock-audit-api';
import { AUDIT_ADMINISTRATORS } from '@tests/fixtures/audit-management/mock-audit-data';

import { AuditLogPage } from './audit-log-page';

let api: AuditApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadAuditApi: () => Promise.resolve(api),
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

const download = vi.hoisted(() => vi.fn());
vi.mock('@/features/examination-management/lib/csv', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadCsv: download,
}));

vi.setConfig({ testTimeout: 15_000 });

const replace = vi.fn();
let search = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/audit-logs',
  useSearchParams: () => new URLSearchParams(search),
}));

beforeEach(() => {
  replace.mockReset();
  download.mockReset();
  Object.values(toast).forEach((fn) => fn.mockReset());
  search = '';
  api = createMockAuditApi({ latencyMs: 0 });
  signInWith(['audit.view']);
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('AuditLogPage', () => {
  it('lists events with full names, outcomes and pagination', async () => {
    renderWithQueries(<AuditLogPage />);
    expect(await screen.findByRole('table', { name: 'Audit events' })).toBeTruthy();
    expect(screen.getAllByText('Daniel Ubani').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Failed').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Showing 1–20 of 64 events/)).toHaveLength(2);
    expect(screen.getByText('Page 1 of 4')).toBeTruthy();
    expect(screen.queryByText(/—/)).toBeNull();
  });

  it('puts filters and pages in the address', async () => {
    renderWithQueries(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit events' });

    fireEvent.click(screen.getByRole('tab', { name: 'Failed' }));
    expect(replace).toHaveBeenLastCalledWith('/audit-logs?outcome=failure', { scroll: false });

    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(replace).toHaveBeenLastCalledWith('/audit-logs?page=2', { scroll: false });

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'blocked' } });
    await waitFor(() =>
      expect(replace).toHaveBeenLastCalledWith('/audit-logs?q=blocked', { scroll: false }),
    );
  });

  it('reads filters from the address and clears them', async () => {
    const list = vi.spyOn(api, 'listEvents');
    search = `administratorId=${AUDIT_ADMINISTRATORS.amaka.id}&area=users&targetType=user&targetId=x`;
    renderWithQueries(<AuditLogPage />);
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          administratorId: AUDIT_ADMINISTRATORS.amaka.id,
          area: 'users',
          targetType: 'user',
          targetId: 'x',
        }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Remove filter: Amaka Okafor' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove filter: Candidate: x' })).toBeTruthy();
    expect(await screen.findByText('No events match these filters')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Users' }));
    expect(replace).toHaveBeenLastCalledWith(
      `/audit-logs?administratorId=${AUDIT_ADMINISTRATORS.amaka.id}&targetType=user&targetId=x`,
      { scroll: false },
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0] as HTMLElement);
    expect(replace).toHaveBeenLastCalledWith('/audit-logs', { scroll: false });
  });

  it('chooses a date range and refuses one that runs backwards', async () => {
    renderWithQueries(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit events' });
    fireEvent.click(screen.getByRole('button', { name: 'Dates' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose dates' });
    fireEvent.change(within(dialog).getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-01' } });
    expect(within(dialog).getByRole('button', { name: 'Show events' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('To'), { target: { value: '2026-12-12' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show events' }));
    expect(replace).toHaveBeenLastCalledWith('/audit-logs?from=2026-12-10&to=2026-12-12', {
      scroll: false,
    });
  });

  it('opens an event with its details', async () => {
    search = 'area=team';
    renderWithQueries(<AuditLogPage />);
    const opener = await screen.findAllByRole('button', {
      name: /Changed the role of Ifeoma Nwosu/,
    });
    fireEvent.click(opener[0] as HTMLElement);
    const sheet = await screen.findByRole('dialog', {
      name: 'Changed the role of Ifeoma Nwosu to Feed Moderator',
    });
    expect(await within(sheet).findByText('Target administrator id')).toBeTruthy();
    expect(within(sheet).getByText('Moving to the Feed team.')).toBeTruthy();
    expect(within(sheet).getByText('admin.team.role_changed')).toBeTruthy();
    expect(within(sheet).getAllByRole('link', { name: 'Ifeoma Nwosu' })[0]).toHaveAttribute(
      'href',
      `/administrators/${AUDIT_ADMINISTRATORS.ifeoma.id}`,
    );

    fireEvent.click(within(sheet).getByRole('button', { name: /Show only .* events/ }));
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining('administratorId='), {
      scroll: false,
    });
  });

  it('exports the filtered log as CSV', async () => {
    search = 'outcome=failure';
    const exportCsv = vi.spyOn(api, 'exportCsv');
    renderWithQueries(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit events' });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(exportCsv).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'failure' }));
    expect(download.mock.calls[0]?.[0]).toBe('audit-log.csv');
    expect(toast.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Audit log exported' }),
    );
  });

  it('warns when the export left rows out, and falls back to a dated file name', async () => {
    vi.spyOn(api, 'exportCsv').mockResolvedValue({
      csv: 'Time (UTC)\r\n',
      fileName: null,
      totalRows: 12_500,
      truncated: true,
    });
    renderWithQueries(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit events' });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(download.mock.calls[0]?.[0]).toMatch(/^audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(toast.warning).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Exported the newest 10,000 of 12,500 events' }),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('tells the administrator when the export fails', async () => {
    vi.spyOn(api, 'exportCsv').mockRejectedValue(new Error('offline'));
    renderWithQueries(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit events' });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t export the audit log' }),
      ),
    );
    expect(download).not.toHaveBeenCalled();
  });

  it('asks for audit.view', () => {
    signInWith([]);
    renderWithQueries(<AuditLogPage />);
    expect(screen.getByText(/audit\.view/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });
});
