import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as CatalogueApiModule from '../../api';
import {
  createApiMock,
  GROUPS,
  LEVELS,
  PROFESSIONS,
  renderWithQueries,
  signInWith,
} from '@tests/support/examination-management/test-utils';
import { moveId } from './levels-panel';
import { ProfessionsPage } from './professions-page';

const api = createApiMock();
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof CatalogueApiModule>()),
  loadCatalogueApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listProfessions.mockResolvedValue(PROFESSIONS);
  api.listGroups.mockResolvedValue(GROUPS);
  api.listLevels.mockResolvedValue(LEVELS);
  signInWith(['exams.view', 'exams.manage']);
});

async function openRowMenu(tableName: string, itemName: string) {
  const table = await screen.findByRole('table', { name: tableName });
  fireEvent.click(within(table).getByRole('button', { name: `Actions for ${itemName}` }));
  return screen.getByRole('menu', { name: `Actions for ${itemName}` });
}

describe('ProfessionsPage', () => {
  it('lists professions with their group and popular flag', async () => {
    renderWithQueries(<ProfessionsPage />);

    const table = await screen.findByRole('table', { name: 'Professions' });
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1] as HTMLElement).getByText('Popular')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Full list')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Education levels · 3' })).toBeInTheDocument();
  });

  it('adds a profession to the popular list after confirming', async () => {
    api.updateProfession.mockResolvedValue({ ...PROFESSIONS[1]!, popular: true });
    renderWithQueries(<ProfessionsPage />);

    fireEvent.click(
      within(await openRowMenu('Professions', 'Dentist')).getByRole('menuitem', {
        name: 'Add to popular',
      }),
    );
    fireEvent.click(
      within(
        screen.getByRole('alertdialog', { name: 'Add Dentist to the popular list?' }),
      ).getByRole('button', {
        name: 'Add to popular',
      }),
    );
    await waitFor(() =>
      expect(api.updateProfession).toHaveBeenCalledWith('dentist', { popular: true }),
    );
  });

  it('hides write actions without exams.manage', async () => {
    signInWith(['exams.view']);
    renderWithQueries(<ProfessionsPage />);
    await screen.findByRole('table', { name: 'Professions' });
    expect(screen.queryByRole('button', { name: /Add profession/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
  });

  it('moves an education level down and saves the whole order', async () => {
    api.reorderLevels.mockResolvedValue(LEVELS);
    renderWithQueries(<ProfessionsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Education levels · 3' }));

    fireEvent.click(
      within(await openRowMenu('Education levels', 'Secondary school')).getByRole('menuitem', {
        name: 'Move down',
      }),
    );
    await waitFor(() =>
      expect(api.reorderLevels).toHaveBeenCalledWith(['a-level', 'secondary', 'doctorate']),
    );
  });

  it('blocks deleting a level candidates have', async () => {
    renderWithQueries(<ProfessionsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Education levels · 3' }));

    fireEvent.click(
      within(await openRowMenu('Education levels', 'A level or high school diploma')).getByRole(
        'menuitem',
        { name: 'Delete level' },
      ),
    );
    expect(
      screen.getByRole('alertdialog', { name: 'You can’t delete A level or high school diploma' }),
    ).toHaveTextContent('388 candidates have this level.');
    expect(api.deleteLevel).not.toHaveBeenCalled();
  });
});

describe('moveId', () => {
  it('moves an id to a new place', () => {
    expect(moveId(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b', 'c'], 'a', 9)).toEqual(['b', 'c', 'a']);
  });
});
