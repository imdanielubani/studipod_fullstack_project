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

function renderFile(attachment: Attachment, isPending = false) {
  render(
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <AttachmentView attachment={attachment} isOnBrand={false} isPending={isPending} />
    </NextIntlClientProvider>,
  );
}

const pdf = (links: Pick<Attachment, 'url' | 'downloadUrl'>): Attachment => ({
  kind: 'pdf',
  name: 'Renal notes.pdf',
  contentType: 'application/pdf',
  sizeBytes: 482_133,
  width: null,
  height: null,
  urlExpiresAt: '2026-12-13T16:00:00.000Z',
  ...links,
});

describe('Messages › downloading a PDF', () => {
  it('opens the PDF in a new tab, with Download beside it', () => {
    renderFile(
      pdf({
        url: 'https://files.test/notes.pdf?sig=view',
        downloadUrl: 'https://files.test/notes.pdf?sig=download',
      }),
    );
    const open = screen.getByRole('link', { name: 'Open Renal notes.pdf' });
    expect(open.getAttribute('href')).toBe('https://files.test/notes.pdf?sig=view');
    expect(open.getAttribute('target')).toBe('_blank');
    const download = screen.getByRole('link', { name: 'Download Renal notes.pdf' });
    expect(download.getAttribute('href')).toBe('https://files.test/notes.pdf?sig=download');
    expect(download.hasAttribute('target')).toBe(false);
  });

  it('saves a PDF without a download link under its name', () => {
    renderFile(pdf({ url: 'blob:http://localhost/notes', downloadUrl: null }));
    const download = screen.getByRole('link', { name: 'Download Renal notes.pdf' });
    expect(download.getAttribute('download')).toBe('Renal notes.pdf');
  });

  it('offers no Download while sending or when the file is unavailable', () => {
    renderFile(pdf({ url: 'blob:http://localhost/notes', downloadUrl: null }), true);
    expect(screen.queryByRole('link', { name: /Download/ })).toBeNull();
  });
});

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
