import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createRef, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES_ERROR_CODES } from '@/features/messaging/api';
import { Composer } from '@/features/messaging/components/composer';
import { SearchResults } from '@/features/messaging/components/search-results';
import { useProblemText } from '@/features/messaging/components/send-problems';
import { TextBubble } from '@/features/messaging/components/thread-items';
import { messagesProblemOf } from '@/features/messaging/hooks/use-messages';
import { messageParts, safeHrefOf } from '@/features/messaging/lib/message-links';
import {
  registerSampleMessagePeople,
  SAMPLE_CONVERSATIONS,
} from '../../../support/fixtures/messages';
import { ApiError, COMMON_ERROR_CODES } from '@/lib/api/api-error';
import { messages } from '@/i18n/messages';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/messages',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

function withProviders(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const links = (text: string) =>
  messageParts(text)
    .filter((part) => part.kind === 'link')
    .map((part) => (part.kind === 'link' ? [part.text, part.href] : []));

describe('messageParts', () => {
  it('links http and https addresses and gives the text back unchanged', () => {
    const text = 'Notes at https://nhs.uk/a?b=1#c and http://example.org/x, see you';
    const parts = messageParts(text);
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(links(text)).toEqual([
      ['https://nhs.uk/a?b=1#c', 'https://nhs.uk/a?b=1#c'],
      ['http://example.org/x', 'http://example.org/x'],
    ]);
  });

  it('opens a bare www. address over https', () => {
    expect(links('Try www.rcoa.ac.uk/exams today')).toEqual([
      ['www.rcoa.ac.uk/exams', 'https://www.rcoa.ac.uk/exams'],
    ]);
  });

  it('leaves the sentence’s punctuation and an unopened bracket out of the link', () => {
    expect(links('See www.nhs.uk.')).toEqual([['www.nhs.uk', 'https://www.nhs.uk/']]);
    expect(links('(see https://x.org/a)')).toEqual([['https://x.org/a', 'https://x.org/a']]);
    expect(links('https://en.wikipedia.org/wiki/Foo_(bar)!')).toEqual([
      ['https://en.wikipedia.org/wiki/Foo_(bar)', 'https://en.wikipedia.org/wiki/Foo_(bar)'],
    ]);
  });

  it('never links other schemes or addresses hidden inside them', () => {
    for (const text of [
      'javascript:alert(1)',
      'javascript:https://evil.example',
      'data:text/html,hello',
      'mailto:sarah@www.nhs.uk',
      'ftp://files.example.org',
      'notwww.example.org',
      'xhttps://example.org',
      'www.',
      'https://localhost',
      'just words',
    ]) {
      expect(links(text)).toEqual([]);
      expect(
        messageParts(text)
          .map((part) => part.text)
          .join(''),
      ).toBe(text);
    }
  });

  it('only accepts http and https as a safe address', () => {
    expect(safeHrefOf('https://nhs.uk')).toBe('https://nhs.uk/');
    expect(safeHrefOf('javascript:alert(1)')).toBeNull();
    expect(safeHrefOf('data:text/html,x')).toBeNull();
    expect(safeHrefOf('https://')).toBeNull();
  });
});

describe('TextBubble links', () => {
  it('opens links in a new tab without telling the site where they came from', () => {
    render(
      withProviders(
        <TextBubble
          text={'Slides: www.example.org/slides and <b>bold</b> javascript:alert(1)'}
          isMine={false}
          isFailed={false}
        />,
      ),
    );
    const link = screen.getByRole('link', { name: 'www.example.org/slides' });
    expect(link.getAttribute('href')).toBe('https://www.example.org/slides');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    // Everything else is escaped text: no HTML, no other links.
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(document.querySelector('b')).toBeNull();
    expect(screen.getByText(/<b>bold<\/b> javascript:alert\(1\)/)).toBeTruthy();
  });

  it('keeps a removed message plain', () => {
    render(
      withProviders(
        <TextBubble text="https://example.org" isMine={false} isFailed={false} isRemoved />,
      ),
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('Composer keyboard hint', () => {
  const renderComposer = () =>
    render(
      withProviders(
        <Composer
          recipient="Sarah Kelly"
          value=""
          onChange={() => undefined}
          onSend={() => undefined}
          inviteHref={null}
          inputRef={createRef<HTMLTextAreaElement>()}
        />,
      ),
    );

  it('shows Enter to send with a keyboard and mouse', () => {
    renderComposer();
    expect(screen.getByText('Enter to send · Shift + Enter for a new line')).toBeTruthy();
  });

  it('hides it on touch screens', () => {
    globalThis.__touchScreen = true;
    renderComposer();
    expect(screen.queryByText(/Enter to send/)).toBeNull();
    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBeNull();
  });
});

describe('Messages problems', () => {
  const of = (code: string) => messagesProblemOf(new ApiError({ status: 400, code, message: '' }));

  it('reads the general rate limit, validation, size and not found codes', () => {
    expect(of(COMMON_ERROR_CODES.rateLimited)).toEqual({ kind: 'rateLimited', retryAt: null });
    expect(of(COMMON_ERROR_CODES.payloadTooLarge)).toEqual({ kind: 'fileTooLarge' });
    expect(of(COMMON_ERROR_CODES.validationFailed)).toEqual({ kind: 'invalid' });
    expect(of(MESSAGES_ERROR_CODES.notFound)).toEqual({ kind: 'notFound' });
  });

  it('words each one for the toast', () => {
    let text: ReturnType<typeof useProblemText> | undefined;
    function Probe() {
      text = useProblemText();
      return null;
    }
    render(withProviders(<Probe />));
    const say = (code: string) => text?.(of(code), 'Sarah Kelly');
    expect(say(COMMON_ERROR_CODES.rateLimited)).toBe(
      'You’re sending messages quickly. Wait a moment, then tap Retry.',
    );
    expect(say(COMMON_ERROR_CODES.payloadTooLarge)).toBe(
      'That file is too large. Choose one of 50 MB or less.',
    );
    expect(say(COMMON_ERROR_CODES.validationFailed)).toBe(
      'That couldn’t be sent as it is. Check what you wrote and try again.',
    );
    expect(say(MESSAGES_ERROR_CODES.notFound)).toBe(
      'That conversation or message isn’t available any more.',
    );
  });
});

describe('SearchResults', () => {
  beforeEach(() => {
    registerSampleMessagePeople();
  });

  const renderSearch = (query: string) =>
    render(
      withProviders(
        <SearchResults
          conversations={SAMPLE_CONVERSATIONS}
          query={query}
          onOpenMatch={() => undefined}
          renderConversation={(conversation) => <span>{conversation.id}</span>}
        />,
      ),
    );

  it('leaves out the Conversations heading when no conversation matches', () => {
    renderSearch('anticoag');
    expect(screen.queryByRole('heading', { name: /Conversations/ })).toBeNull();
    expect(screen.getByRole('heading', { name: /Messages/ })).toBeTruthy();
  });

  it('shows it when a name matches', () => {
    renderSearch('rahul');
    expect(screen.getByRole('heading', { name: 'Conversations · 1' })).toBeTruthy();
  });
});
