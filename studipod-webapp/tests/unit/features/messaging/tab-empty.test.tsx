import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { TabEmpty } from '@/features/messaging/components/messages-states';
import { messages } from '@/i18n/messages';

function renderEmpty(kind: Parameters<typeof TabEmpty>[0]['kind']) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <TabEmpty kind={kind} onShowArchived={() => undefined} />
    </NextIntlClientProvider>,
  );
}

describe('empty Messages tabs', () => {
  it('explains Message requests with an icon, centred', () => {
    const { container } = renderEmpty('requests');
    const section = screen.getByRole('region', { name: 'No message requests' });
    expect(
      screen.getByText('People who aren’t your partners can send you one message. It shows here.'),
    ).toBeTruthy();
    expect(container.querySelector('span[aria-hidden].rounded-full')?.firstChild).toBeTruthy();
    expect(section.className).toContain('justify-center');
    expect(section.className).toContain('text-center');
  });

  it('tells you how archiving works on an empty Archived tab', () => {
    renderEmpty('archived');
    expect(screen.getByRole('region', { name: 'No archived conversations' })).toBeTruthy();
    expect(screen.getByText(/Archive a chat from its ⋯ menu/)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
