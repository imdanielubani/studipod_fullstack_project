import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import type * as CatalogueApiModule from '../../api';
import {
  buildRequest,
  COUNTRIES,
  createApiMock,
  EXAMS,
  GROUPS,
  PROFESSIONS,
  renderWithQueries,
  REQUEST_COUNTS,
  signInWith,
} from '@tests/support/examination-management/test-utils';
import { RequestsPage } from './requests-page';

const api = createApiMock();
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof CatalogueApiModule>()),
  loadCatalogueApi: () => Promise.resolve(api),
}));

const WAITING = [
  buildRequest(),
  buildRequest({
    id: 'req_2',
    type: 'profession',
    name: 'Radiographer',
    countryCode: null,
    countryName: null,
    askedCount: 4,
  }),
];

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.requestCounts.mockResolvedValue(REQUEST_COUNTS);
  api.listRequests.mockImplementation(async (status) =>
    status === 'waiting'
      ? WAITING
      : status === 'added'
        ? [
            buildRequest({
              id: 'req_3',
              name: 'Nurse',
              type: 'profession',
              status: 'matched',
              resultName: 'Nurse or midwife',
              resolvedAt: '2026-11-26T10:00:00.000Z',
              resolvedBy: { id: 'adm_2', name: 'Aisha Bello' },
            }),
          ]
        : [],
  );
  api.listCountries.mockResolvedValue(COUNTRIES);
  api.listGroups.mockResolvedValue(GROUPS);
  api.listExams.mockResolvedValue(EXAMS);
  api.listProfessions.mockResolvedValue(PROFESSIONS);
  signInWith(['exams.view', 'exams.manage']);
});

async function openRowMenu(name: string) {
  const table = await screen.findByRole('table', { name: 'Waiting requests' });
  fireEvent.click(within(table).getByRole('button', { name: `Actions for ${name}` }));
  return screen.getByRole('menu', { name: `Actions for ${name}` });
}

describe('RequestsPage', () => {
  it('shows waiting requests with counts in the tabs and header', async () => {
    renderWithQueries(<RequestsPage />);

    const table = await screen.findByRole('table', { name: 'Waiting requests' });
    expect(within(table).getByText('MRCEM Primary')).toBeInTheDocument();
    expect(within(table).getByText('Any country')).toBeInTheDocument();
    expect(within(table).getByText('12 candidates')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Waiting · 2' })).toBeInTheDocument();
    expect(screen.getByText('Candidates waiting')).toBeInTheDocument();
  });

  it('shows what happened to added and matched requests', async () => {
    renderWithQueries(<RequestsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Added · 1' }));
    const table = await screen.findByRole('table', { name: 'Added requests' });
    expect(within(table).getByText('Matched to Nurse or midwife')).toBeInTheDocument();
    expect(within(table).getByText('26 Nov 2026 · Aisha Bello')).toBeInTheDocument();
  });

  it('needs a reason to decline, then declines with it', async () => {
    api.declineRequest.mockResolvedValue(
      buildRequest({ status: 'declined', declineReason: 'not-supported' }),
    );
    renderWithQueries(<RequestsPage />);

    fireEvent.click(
      within(await openRowMenu('MRCEM Primary')).getByRole('menuitem', { name: 'Decline' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Decline MRCEM Primary?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(
      within(dialog).getByText('Choose a reason. It’s shown to the candidates.'),
    ).toBeInTheDocument();
    expect(api.declineRequest).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Reason'), {
      target: { value: 'not-supported' },
    });
    fireEvent.change(within(dialog).getByLabelText('Message to candidates (optional)'), {
      target: { value: 'We focus on licensing exams for now.' },
    });
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Email the 12 candidates' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));

    await waitFor(() =>
      expect(api.declineRequest).toHaveBeenCalledWith('req_1', {
        reason: 'not-supported',
        message: 'We focus on licensing exams for now.',
        notify: false,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Decline MRCEM Primary?' })).toBeNull(),
    );
  });

  it('adds a requested profession to a group', async () => {
    api.addRequest.mockResolvedValue(buildRequest({ id: 'req_2', status: 'added' }));
    renderWithQueries(<RequestsPage />);
    await waitFor(() => expect(api.listGroups).toHaveBeenCalled());

    fireEvent.click(
      within(await openRowMenu('Radiographer')).getByRole('menuitem', {
        name: 'Add to professions',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Add Radiographer to professions' });
    await within(dialog).findByRole('option', { name: 'Health' });
    fireEvent.change(within(dialog).getByLabelText('Group'), { target: { value: 'health' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add profession' }));

    await waitFor(() =>
      expect(api.addRequest).toHaveBeenCalledWith('req_2', {
        name: 'Radiographer',
        groupId: 'health',
        notify: true,
      }),
    );
  });

  it('adds a requested exam in the category it was asked under, or none', async () => {
    api.addRequest.mockResolvedValue(buildRequest({ status: 'added' }));
    renderWithQueries(<RequestsPage />);
    await waitFor(() => expect(api.listGroups).toHaveBeenCalled());

    fireEvent.click(
      within(await openRowMenu('MRCEM Primary')).getByRole('menuitem', {
        name: 'Add to the catalogue',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: /Add MRCEM Primary/ });
    await within(dialog).findByRole('option', { name: 'Health' });
    expect(within(dialog).getByLabelText('Category')).toHaveValue('health');
    expect(within(dialog).getByText('Asked under Health.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add exam' }));

    await waitFor(() =>
      expect(api.addRequest).toHaveBeenCalledWith('req_1', {
        name: 'MRCEM Primary',
        countryCode: 'GB',
        groupId: null,
        notify: true,
      }),
    );
  });

  it('closes the dialog when someone else already resolved the request', async () => {
    api.matchRequest.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'REQUEST_ALREADY_RESOLVED',
        message: 'x',
        meta: { status: 'added' },
      }),
    );
    renderWithQueries(<RequestsPage />);
    await waitFor(() => expect(api.listExams).toHaveBeenCalled());

    fireEvent.click(
      within(await openRowMenu('MRCEM Primary')).getByRole('menuitem', {
        name: 'Match to an existing exam',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Match MRCEM Primary to an exam you have' });
    await within(dialog).findByRole('option', { name: 'Final FRCA · United Kingdom' });
    fireEvent.change(within(dialog).getByLabelText('Existing exam'), {
      target: { value: 'gb-final-frca' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Match' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Match MRCEM Primary/ })).toBeNull(),
    );
    expect(api.matchRequest).toHaveBeenCalledWith('req_1', {
      itemId: 'gb-final-frca',
      notify: true,
    });
  });

  it('hides the actions without exams.manage', async () => {
    signInWith(['exams.view']);
    renderWithQueries(<RequestsPage />);
    await screen.findByRole('table', { name: 'Waiting requests' });
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
  });
});
