import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { Component, type ReactElement, type ReactNode } from 'react';

import { createMockExamsApi } from '../../../support/mocks/examinations/mock-exams-api';
import type { ExamsApi } from '@/features/examinations/api/contract';
import { useRecentlyAdded } from '@/features/examinations/lib/recently-added';
import { messages } from '@/i18n/messages';

/**
 * The exams API the components under test talk to. Each test starts from the dev mock's
 * account (Final FRCA as the main exam, then FFICM Final), answering at once.
 */
export const examsApi: { current: ExamsApi } = { current: createMockExamsApi({ latencyMs: 0 }) };

export function resetExamsApi(): ExamsApi {
  examsApi.current = createMockExamsApi({ latencyMs: 0 });
  useRecentlyAdded.setState({ ids: [] });
  return examsApi.current;
}

/** Renders with translations and a fresh query cache that retries at once. */
export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** What next/navigation's notFound() throws in these tests. */
export const NOT_FOUND = 'NEXT_NOT_FOUND';

/** Shows "Page not found" where the real app would render the not-found page. */
export class NotFoundBoundary extends Component<{ children: ReactNode }, { isNotFound: boolean }> {
  override state = { isNotFound: false };

  static getDerivedStateFromError(error: unknown) {
    if (error instanceof Error && error.message === NOT_FOUND) return { isNotFound: true };
    throw error;
  }

  override render() {
    return this.state.isNotFound ? <p>Page not found</p> : this.props.children;
  }
}
