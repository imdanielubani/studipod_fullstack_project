import type { PrismaService } from '../../../database/prisma.service';
import type { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { AdminAnnouncementAudiences } from './admin-announcement-audiences.service';

function setup() {
  const snapshot = {
    listCountries: () => [
      { code: 'GB', name: 'United Kingdom' },
      { code: 'NG', name: 'Nigeria' },
    ],
    listDirectoryExams: () => [{ id: 'frca', name: 'Final FRCA' }],
    countryName: (code: string) => ({ GB: 'United Kingdom' })[code] ?? code,
    examDetails: (id: string) => (id === 'frca' ? { name: 'Final FRCA' } : null),
  };
  const prisma = { user: { count: jest.fn(() => Promise.resolve(312)) } };
  const audiences = new AdminAnnouncementAudiences(
    prisma as unknown as PrismaService,
    { snapshot: () => Promise.resolve(snapshot) } as unknown as CatalogueStore,
  );
  return { audiences, prisma };
}

describe('AdminAnnouncementAudiences', () => {
  it('offers the catalogue countries and live exams', async () => {
    const { audiences } = setup();
    expect(await audiences.options()).toEqual({
      countries: [
        { value: 'GB', label: 'United Kingdom' },
        { value: 'NG', label: 'Nigeria' },
      ],
      exams: [{ value: 'frca', label: 'Final FRCA' }],
    });
  });

  it('accepts catalogue countries and exams, and refuses others', async () => {
    const { audiences } = setup();
    expect(await audiences.checked({ countries: ['gb'], exams: ['frca'] })).toEqual({
      countries: ['GB'],
      exams: ['frca'],
      verifiedOnly: false,
    });
    await expect(audiences.checked({ countries: ['XX'] })).rejects.toMatchObject({
      code: 'notifications.unknown_audience',
      meta: { field: 'countries', value: 'XX' },
    });
    await expect(audiences.checked({ exams: ['gone'] })).rejects.toMatchObject({
      meta: { field: 'exams', value: 'gone' },
    });
    expect(await audiences.checked(undefined)).toEqual({
      countries: [],
      exams: [],
      verifiedOnly: false,
    });
  });

  it('counts active candidates in the audience', async () => {
    const { audiences, prisma } = setup();
    expect(await audiences.count({ countries: ['GB'], exams: [], verifiedOnly: true })).toBe(312);
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
      }) as unknown,
    });
  });

  it('names a stored audience, even when an exam left the catalogue', async () => {
    const { audiences } = setup();
    const name = await audiences.namer();
    expect(name({ countries: ['GB'], exams: ['frca', 'gone'], verifiedOnly: true })).toEqual({
      countries: [{ value: 'GB', label: 'United Kingdom' }],
      exams: [
        { value: 'frca', label: 'Final FRCA' },
        { value: 'gone', label: 'An exam no longer in the catalogue' },
      ],
      verifiedOnly: true,
    });
    expect(name({})).toEqual({ countries: [], exams: [], verifiedOnly: false });
  });
});
