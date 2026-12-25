import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/http/api-error';

import type * as CatalogueApiModule from '../../api';
import {
  COUNTRIES,
  createApiMock,
  EXAMS,
  GROUPS,
  renderWithQueries,
  signInWith,
} from '@tests/support/examination-management/test-utils';
import { coversFrom } from './exam-form-dialog';
import { ExamCataloguePage } from './exam-catalogue-page';

const api = createApiMock();
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof CatalogueApiModule>()),
  loadCatalogueApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listExams.mockResolvedValue(EXAMS);
  api.listCountries.mockResolvedValue(COUNTRIES);
  api.listGroups.mockResolvedValue(GROUPS);
  signInWith(['exams.view', 'exams.manage']);
});

async function table() {
  return screen.findByRole('table', { name: 'Exams' });
}

async function openRowMenu(name: string) {
  fireEvent.click(within(await table()).getByRole('button', { name: `Actions for ${name}` }));
  return screen.getByRole('menu', { name: `Actions for ${name}` });
}

describe('ExamCataloguePage', () => {
  it('lists exams with their country, candidates and status, and filters by tab', async () => {
    renderWithQueries(<ExamCataloguePage />);

    const rows = within(await table()).getAllByRole('row');
    expect(rows).toHaveLength(5);
    expect(within(rows[1] as HTMLElement).getByText('Final FRCA')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('1,284')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All · 4' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('tab', { name: 'Hidden · 1' }));
    const hiddenRows = within(await table()).getAllByRole('row');
    expect(hiddenRows).toHaveLength(2);
    expect(within(hiddenRows[1] as HTMLElement).getByText('SQE1')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 1 hidden exam')).toBeInTheDocument();
  });

  it('explains an empty search and clears it', async () => {
    renderWithQueries(<ExamCataloguePage />);
    await table();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search exams' }), {
      target: { value: 'MRCEM' },
    });

    expect(screen.getByText('No exams match “MRCEM”')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await table()).toBeInTheDocument();
  });

  it('hides write actions without exams.manage', async () => {
    signInWith(['exams.view']);
    renderWithQueries(<ExamCataloguePage />);
    await table();

    expect(screen.queryByRole('button', { name: /Add exam/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
  });

  it('shows no data without exams.view', () => {
    signInWith(['tickets.view']);
    renderWithQueries(<ExamCataloguePage />);
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
  });

  it('hides an exam after confirming', async () => {
    api.setExamLive.mockResolvedValue({ ...EXAMS[1]!, status: 'hidden' });
    renderWithQueries(<ExamCataloguePage />);

    fireEvent.click(
      within(await openRowMenu('Primary FRCA')).getByRole('menuitem', {
        name: 'Hide from candidates',
      }),
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Hide Primary FRCA from candidates?' });
    expect(
      within(dialog).getByText(
        'The 963 candidates who chose it keep it, and their matches carry on',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide exam' }));

    await waitFor(() => expect(api.setExamLive).toHaveBeenCalledWith('gb-primary-frca', false));
    await waitFor(() => expect(api.listExams).toHaveBeenCalledTimes(2));
  });

  it('offers to hide an exam candidates have chosen instead of deleting it', async () => {
    api.setExamLive.mockResolvedValue({ ...EXAMS[0]!, status: 'hidden' });
    renderWithQueries(<ExamCataloguePage />);

    fireEvent.click(
      within(await openRowMenu('Final FRCA')).getByRole('menuitem', { name: 'Delete exam' }),
    );
    const dialog = screen.getByRole('alertdialog', { name: 'You can’t delete Final FRCA' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide instead' }));

    await waitFor(() => expect(api.setExamLive).toHaveBeenCalledWith('gb-final-frca', false));
    expect(api.deleteExam).not.toHaveBeenCalled();
  });

  it('turns a 409 in use on delete into the hide-instead dialog', async () => {
    api.deleteExam.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'CATALOGUE_IN_USE',
        message: 'x',
        meta: { candidates: 3 },
      }),
    );
    renderWithQueries(<ExamCataloguePage />);

    fireEvent.click(
      within(await openRowMenu('SQE1')).getByRole('menuitem', { name: 'Delete exam' }),
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog', { name: 'Delete SQE1?' })).getByRole('button', {
        name: 'Delete exam',
      }),
    );

    expect(
      await screen.findByRole('alertdialog', { name: 'You can’t delete SQE1' }),
    ).toHaveTextContent('3 candidates have chosen it.');
  });

  it('shows a duplicate name under the name field when adding', async () => {
    api.createExam.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'CATALOGUE_DUPLICATE',
        message: 'Final FRCA is already in the list for United Kingdom.',
        meta: { field: 'name' },
        fieldErrors: [{ field: 'name', issue: 'duplicate' }],
      }),
    );
    renderWithQueries(<ExamCataloguePage />);
    await table();
    await waitFor(() => expect(api.listCountries).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole('button', { name: 'Add exam' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Add an exam' });
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'Final FRCA' },
    });
    await within(dialog).findByRole('option', { name: 'United Kingdom' });
    fireEvent.change(within(dialog).getByLabelText('Country'), { target: { value: 'GB' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add exam' }));

    expect(
      await within(dialog).findByText('Final FRCA is already in the list for United Kingdom.'),
    ).toBeInTheDocument();
    expect(api.createExam).toHaveBeenCalledWith({
      name: 'Final FRCA',
      countryCode: 'GB',
      live: true,
    });
    expect(within(dialog).getByLabelText('Exam name')).toHaveAttribute('aria-invalid', 'true');
  });

  it('adds an exam with its directory details, sending only what was filled in', async () => {
    api.createExam.mockResolvedValue(EXAMS[0]!);
    renderWithQueries(<ExamCataloguePage />);
    await table();
    await waitFor(() => expect(api.listGroups).toHaveBeenCalled());

    fireEvent.click(screen.getAllByRole('button', { name: 'Add exam' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Add an exam' });
    fireEvent.change(within(dialog).getByLabelText('Exam name'), {
      target: { value: 'MRCEM Primary' },
    });
    await within(dialog).findByRole('option', { name: 'United Kingdom' });
    fireEvent.change(within(dialog).getByLabelText('Country'), { target: { value: 'GB' } });
    await within(dialog).findByRole('option', { name: 'Health' });
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: 'health' } });
    fireEvent.change(within(dialog).getByLabelText('What it covers (optional)'), {
      target: { value: 'Anatomy\n\n anatomy \nPhysiology' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'September' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'March' }));
    expect(within(dialog).getByRole('button', { name: 'March' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add exam' }));

    await waitFor(() =>
      expect(api.createExam).toHaveBeenCalledWith({
        name: 'MRCEM Primary',
        countryCode: 'GB',
        live: true,
        groupId: 'health',
        covers: ['Anatomy', 'Physiology'],
        usualMonths: [3, 9],
      }),
    );
  });

  it('edits only the directory details that changed', async () => {
    api.updateExam.mockResolvedValue(EXAMS[0]!);
    renderWithQueries(<ExamCataloguePage />);
    fireEvent.click(
      within(await openRowMenu('Final FRCA')).getByRole('menuitem', { name: /^Edit/ }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Edit Final FRCA' });
    expect(within(dialog).getByLabelText('Exam body (optional)')).toHaveValue(
      'Royal College of Anaesthetists',
    );
    fireEvent.change(within(dialog).getByLabelText('Summary (optional)'), {
      target: { value: '  Written papers and orals.  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'All year' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.updateExam).toHaveBeenCalledWith('gb-final-frca', {
        summary: 'Written papers and orals.',
        usualMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      }),
    );
  });

  it('refuses more subjects than the directory shows', async () => {
    renderWithQueries(<ExamCataloguePage />);
    fireEvent.click(
      within(await openRowMenu('Final FRCA')).getByRole('menuitem', { name: /^Edit/ }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Edit Final FRCA' });
    const many = Array.from({ length: 13 }, (_, n) => `Subject ${n + 1}`).join('\n');
    fireEvent.change(within(dialog).getByLabelText('What it covers (optional)'), {
      target: { value: many },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('List up to 12 subjects.')).toBeInTheDocument();
    expect(api.updateExam).not.toHaveBeenCalled();
  });

  it('shows each exam’s category under its name', async () => {
    renderWithQueries(<ExamCataloguePage />);
    expect(within(await table()).getAllByText('Health · ID gb-final-frca').length).toBeGreaterThan(
      0,
    );
  });

  it('says so when the catalogue fails to load', async () => {
    api.listExams.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x', requestId: 'err_42' }),
    );
    renderWithQueries(<ExamCataloguePage />);

    expect(await screen.findByText('We couldn’t load the catalogue')).toBeInTheDocument();
    expect(screen.getByText(/quote reference err_42/)).toBeInTheDocument();
  });
});

describe('coversFrom', () => {
  it('keeps one tidy subject per line, without blanks or repeats', () => {
    expect(coversFrom(' Anatomy \n\nPhysiology\nanatomy\n  Renal   physiology ')).toEqual([
      'Anatomy',
      'Physiology',
      'Renal physiology',
    ]);
  });
});
