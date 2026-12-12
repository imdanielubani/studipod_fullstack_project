import { previewText } from './notification-content.service';

describe('previewText', () => {
  it('shows the words of a message, or a file’s caption', () => {
    expect(previewText({ body: 'See you at 7', attachment: null })).toBe('See you at 7');
    expect(
      previewText({ body: 'The ECG', attachment: { kind: 'image', fileName: 'ecg.jpg' } }),
    ).toBe('The ECG');
  });

  it('says what was sent when a file has no caption', () => {
    expect(previewText({ body: '', attachment: { kind: 'image', fileName: 'photo.jpg' } })).toBe(
      'Sent a photo',
    );
    expect(previewText({ body: '', attachment: { kind: 'pdf', fileName: 'Notes.pdf' } })).toBe(
      'Sent a PDF: Notes.pdf',
    );
  });
});
