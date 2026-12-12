import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { describe, expect, it } from 'vitest';

import type { Attachment } from '@/features/messaging/api';
import { AttachmentView } from '@/features/messaging/components/attachment-views';
import { messages } from '@/i18n/messages';

const photo = (links: Pick<Attachment, 'url' | 'downloadUrl'>): Attachment => ({
  kind: 'image',
  name: 'ECG chart.png',
  contentType: 'image/png',
  sizeBytes: 1_200,
  width: 400,
  height: 300,
  urlExpiresAt: '2026-12-13T16:00:00.000Z',
  ...links,
});

function openPhoto(attachment: Attachment) {
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <AttachmentView attachment={attachment} isOnBrand={false} />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getAllByRole('button')[0]!);
  return screen.getByRole('link', { name: 'Download' });
}

describe('Messages › downloading a photo', () => {
  it('uses the download link, which saves the photo under its name', () => {
    const link = openPhoto(
      photo({
        url: 'https://files.test/ecg.png?sig=view',
        downloadUrl: 'https://files.test/ecg.png?sig=download',
      }),
    );
    expect(link.getAttribute('href')).toBe('https://files.test/ecg.png?sig=download');
    expect(link.hasAttribute('download')).toBe(false);
    expect(link.hasAttribute('target')).toBe(false);
  });

  it('saves a photo without a download link (still on this device) under its name', () => {
    const link = openPhoto(photo({ url: 'blob:http://localhost/ecg', downloadUrl: null }));
    expect(link.getAttribute('href')).toBe('blob:http://localhost/ecg');
    expect(link.getAttribute('download')).toBe('ECG chart.png');
  });
});
