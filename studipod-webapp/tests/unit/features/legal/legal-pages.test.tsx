import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '@/constants/routes';
import type { LegalApi, LegalDocument } from '@/features/legal/api';
import { createHttpLegalApi } from '@/features/legal/api/http-legal-api';
import { LegalDocumentContent } from '@/features/legal/components/legal-document';
import { PublicLegalPage } from '@/features/legal/components/public-legal-page';
import { TermsSettings } from '@/features/settings/components/sections/terms-settings';
import { ApiError } from '@/lib/api/api-error';
import { setDateFormat } from '@/lib/utilities/date-preferences';
import { messages } from '@/i18n/messages';

const api = vi.hoisted(() => ({ current: null as LegalApi | null }));
vi.mock('@/features/legal/api', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, loadLegalApi: () => Promise.resolve(api.current) };
});

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/legal/terms',
}));

const TERMS: LegalDocument = {
  key: 'terms',
  title: 'Terms of service',
  version: 3,
  publishedAt: '2026-12-20T09:00:00.000Z',
  body: '## 1. Who we are\n\nStudiPod helps candidates **study together**.\n\n- Be kind\n- Be on time',
};

const PRIVACY: LegalDocument = {
  key: 'privacy',
  title: 'Privacy policy',
  version: 2,
  publishedAt: '2026-11-01T09:00:00.000Z',
  body: 'Private.',
};

function fakeApi(documents: LegalDocument[] = [TERMS, PRIVACY]): LegalApi {
  return {
    list: vi.fn(async () => documents.map(({ body: _body, ...summary }) => summary)),
    get: vi.fn(async (key) => {
      const found = documents.find((document) => document.key === key);
      if (!found) throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Not found' });
      return found;
    }),
  };
}

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.current = fakeApi();
  setDateFormat('weekday');
});

afterEach(() => {
  setDateFormat('weekday');
  vi.unstubAllGlobals();
});

describe('a legal document', () => {
  it('shows the published title, text, version and when it was last updated', async () => {
    renderWithProviders(<LegalDocumentContent documentKey="terms" fallbackTitle="Terms" />);
    expect(await screen.findByRole('heading', { name: 'Terms of service' })).toBeTruthy();
    expect(screen.getByText('Last updated 20 Dec 2026 · Version 3')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '1. Who we are' })).toBeTruthy();
    expect(screen.getByText('study together').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Be kind',
      'Be on time',
    ]);
  });

  it('follows the chosen date format', async () => {
    setDateFormat('numeric');
    renderWithProviders(<LegalDocumentContent documentKey="terms" fallbackTitle="Terms" />);
    expect(await screen.findByText('Last updated 20/12/2026 · Version 3')).toBeTruthy();
  });

  it('shows markup in the text as text and never runs it', async () => {
    const win = window as unknown as { __legalRan?: boolean };
    api.current = fakeApi([
      {
        ...TERMS,
        body: '<script>window.__legalRan = true</script>\n\n<img src=x onerror="window.__legalRan = true">\n\n[Open](javascript:window.__legalRan=true)',
      },
    ]);
    const { container } = renderWithProviders(
      <LegalDocumentContent documentKey="terms" fallbackTitle="Terms" />,
    );
    expect(await screen.findByText('<script>window.__legalRan = true</script>')).toBeTruthy();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(win.__legalRan).toBeUndefined();
  });

  it('says when it couldn’t load, and tries again', async () => {
    const get = vi
      .fn<LegalApi['get']>()
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', message: 'Offline' }))
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK', message: 'Offline' }))
      .mockResolvedValue(TERMS);
    api.current = { ...fakeApi(), get };
    renderWithProviders(<LegalDocumentContent documentKey="terms" fallbackTitle="Terms" />);
    expect(
      await screen.findByText('We couldn’t load this document', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Terms' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Terms of service' })).toBeTruthy();
  });

  it('says when a document isn’t published', async () => {
    api.current = fakeApi([PRIVACY]);
    renderWithProviders(<LegalDocumentContent documentKey="terms" fallbackTitle="Terms" />);
    expect(await screen.findByText('This document isn’t available')).toBeTruthy();
  });
});

describe('reading signed out', () => {
  it('opens on its own page with the other documents and ways to log in or sign up', async () => {
    renderWithProviders(<PublicLegalPage documentKey="terms" fallbackTitle="Terms" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of service' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe(ROUTES.login);
    expect((await screen.findByRole('link', { name: 'Privacy policy' })).getAttribute('href')).toBe(
      '/legal/privacy',
    );
    expect(ROUTES.terms).toBe('/legal/terms');
    expect(ROUTES.privacy).toBe('/legal/privacy');
  });
});

describe('Terms & privacy in Settings', () => {
  it('lists each document with when it was last updated', async () => {
    renderWithProviders(<TermsSettings />);
    expect(await screen.findByText('Updated 20 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Updated 1 Nov 2026')).toBeTruthy();
    // Not published: listed by name without a date.
    expect(screen.getByText('Cookie policy')).toBeTruthy();
  });
});

describe('the legal API', () => {
  it('reads the public routes without a token', async () => {
    const fetch = vi.fn(async () =>
      Response.json({
        data: [{ key: 'terms', title: 'T', version: 1, publishedAt: TERMS.publishedAt }],
      }),
    );
    vi.stubGlobal('fetch', fetch);
    const list = await createHttpLegalApi('https://api.test/api/v1').list();
    expect(list[0]?.key).toBe('terms');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/api/v1/legal');
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();

    fetch.mockResolvedValueOnce(Response.json({ data: { ...TERMS, version: 'x' } }));
    await expect(createHttpLegalApi('https://api.test/api/v1').get('terms')).rejects.toThrow();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });
});
