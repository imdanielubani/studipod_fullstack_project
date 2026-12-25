import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import type * as CatalogueApiModule from '../../api';
import {
  COUNTRIES,
  createApiMock,
  GROUPS,
  LANGUAGES,
  REGIONS,
  renderWithQueries,
  signInWith,
} from '@tests/support/examination-management/test-utils';
import { TaxonomyPage } from './taxonomy-page';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const api = createApiMock();
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof CatalogueApiModule>()),
  loadCatalogueApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  push.mockReset();
  api.listCountries.mockResolvedValue(COUNTRIES);
  api.listLanguages.mockResolvedValue(LANGUAGES);
  api.listGroups.mockResolvedValue(GROUPS);
  api.listRegions.mockImplementation(async (code) => (code === 'GB' ? REGIONS : []));
  signInWith(['exams.view', 'exams.manage']);
});

async function openRowMenu(tableName: string, itemName: string) {
  const table = await screen.findByRole('table', { name: tableName });
  fireEvent.click(within(table).getByRole('button', { name: `Actions for ${itemName}` }));
  return screen.getByRole('menu', { name: `Actions for ${itemName}` });
}

describe('TaxonomyPage', () => {
  it('lists countries with their regions and time zones', async () => {
    renderWithQueries(<TaxonomyPage />);
    const table = await screen.findByRole('table', { name: 'Countries' });
    expect(within(table).getByText('16 states')).toBeInTheDocument();
    expect(within(table).getByText('2 time zones')).toBeInTheDocument();
    expect(within(table).getByText('Whole country')).toBeInTheDocument();
  });

  it('hides a country from onboarding after confirming', async () => {
    api.setCountryHidden.mockResolvedValue({ ...COUNTRIES[2]!, hidden: true });
    renderWithQueries(<TaxonomyPage />);

    fireEvent.click(
      within(await openRowMenu('Countries', 'France')).getByRole('menuitem', {
        name: 'Hide from onboarding',
      }),
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog', { name: 'Hide France from onboarding?' })).getByRole(
        'button',
        { name: 'Hide country' },
      ),
    );
    await waitFor(() => expect(api.setCountryHidden).toHaveBeenCalledWith('FR', true));
  });

  it('opens a country’s regions and explains a country without any', async () => {
    renderWithQueries(<TaxonomyPage />);
    fireEvent.click(
      within(await openRowMenu('Countries', 'France')).getByRole('menuitem', {
        name: 'Manage regions',
      }),
    );
    expect(await screen.findByText('France uses one region')).toBeInTheDocument();
    expect(api.listRegions).toHaveBeenCalledWith('FR');
  });

  it('shows a duplicate region name under the name field', async () => {
    api.createRegion.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'CATALOGUE_DUPLICATE',
        message: 'London is already a region in the United Kingdom.',
        meta: { field: 'name' },
      }),
    );
    renderWithQueries(<TaxonomyPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Regions & time zones' }));
    await screen.findByRole('table', { name: 'Regions in United Kingdom' });

    fireEvent.click(screen.getAllByRole('button', { name: 'Add region' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Add a region' });
    fireEvent.change(within(dialog).getByLabelText('Region name'), { target: { value: 'London' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add region' }));

    expect(
      await within(dialog).findByText('London is already a region in the United Kingdom.'),
    ).toBeInTheDocument();
    expect(api.createRegion).toHaveBeenCalledWith('GB', {
      name: 'London',
      timezones: [{ id: 'Europe/London' }],
    });
  });

  it('blocks deleting a group that still has professions', async () => {
    renderWithQueries(<TaxonomyPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Profession groups · 2' }));

    fireEvent.click(
      within(await openRowMenu('Profession groups', 'Health')).getByRole('menuitem', {
        name: 'Delete group',
      }),
    );
    const dialog = screen.getByRole('alertdialog', { name: 'You can’t delete Health' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open Professions & levels' }));
    expect(push).toHaveBeenCalledWith('/examinations/professions');
    expect(api.deleteGroup).not.toHaveBeenCalled();
  });

  it('hides write actions without exams.manage', async () => {
    signInWith(['exams.view']);
    renderWithQueries(<TaxonomyPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Languages · 2' }));
    await screen.findByRole('table', { name: 'Languages' });
    expect(screen.queryByRole('button', { name: /Add language/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
  });
});
