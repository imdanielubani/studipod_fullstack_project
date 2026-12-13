import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { reportedFileSchema, type ReportedFile } from '../../api/contract';
import { ReportedFileView } from './private-messages';

const file = (overrides: Partial<ReportedFile> = {}): ReportedFile => ({
  kind: 'image',
  name: 'exam-timetable.png',
  contentType: 'image/png',
  sizeBytes: 184_320,
  width: 480,
  height: 320,
  url: 'https://files.example.com/view/1',
  downloadUrl: 'https://files.example.com/download/1',
  urlExpiresAt: '2026-12-12T10:10:00.000Z',
  ...overrides,
});

describe('reportedFileSchema', () => {
  it('reads downloadUrl, and older responses without it as null', () => {
    const { downloadUrl, ...older } = file();
    expect(reportedFileSchema.parse(file()).downloadUrl).toBe(downloadUrl);
    expect(reportedFileSchema.parse(older).downloadUrl).toBeNull();
  });
});

describe('ReportedFileView', () => {
  it('offers Open and Download for a photo, using the download link', () => {
    render(<ReportedFileView file={file()} />);
    expect(screen.getByRole('img', { name: /exam-timetable\.png/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open exam-timetable.png' })).toHaveAttribute(
      'href',
      'https://files.example.com/view/1',
    );
    const download = screen.getByRole('link', { name: 'Download exam-timetable.png' });
    expect(download).toHaveAttribute('href', 'https://files.example.com/download/1');
    expect(download).toHaveAttribute('download', 'exam-timetable.png');
  });

  it('falls back to the plain link with the download attribute for a PDF', () => {
    render(
      <ReportedFileView
        file={file({
          kind: 'pdf',
          name: 'invoice.pdf',
          contentType: 'application/pdf',
          downloadUrl: null,
        })}
      />,
    );
    expect(screen.getByRole('link', { name: 'Open invoice.pdf' })).toHaveAttribute(
      'target',
      '_blank',
    );
    const download = screen.getByRole('link', { name: 'Download invoice.pdf' });
    expect(download).toHaveAttribute('href', 'https://files.example.com/view/1');
    expect(download).toHaveAttribute('download', 'invoice.pdf');
  });

  it('offers nothing to download when the file can’t be shown', () => {
    render(<ReportedFileView file={file({ url: null, downloadUrl: null })} />);
    expect(screen.getByText(/can’t be shown right now/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
