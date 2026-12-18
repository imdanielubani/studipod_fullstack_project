import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { toPerson } from '@/features/feed/api/adapt';
import { FeedAvatar } from '@/features/feed/components/feed-avatar';

// Profile photos in the Feed: posts, comments, reels and profiles share one avatar.
const PHOTO = 'https://media.example.com/candidates/1/photo-1.webp';
const person = { initials: 'AN', tone: 'blue' as const };

describe('FeedAvatar', () => {
  it('shows the profile photo when the person has one', () => {
    const { container } = render(<FeedAvatar person={{ ...person, photoUrl: PHOTO }} size={40} />);
    const image = container.querySelector('img');
    expect(image?.getAttribute('src')).toBe(PHOTO);
    expect(image?.getAttribute('alt')).toBe('');
    expect(container.textContent).toBe('');
  });

  it('shows the initials without a photo', () => {
    const { container } = render(<FeedAvatar person={{ ...person, photoUrl: null }} size={40} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('AN');
  });

  it('falls back to the initials when the photo fails to load', () => {
    const { container } = render(<FeedAvatar person={{ ...person, photoUrl: PHOTO }} size={40} />);
    const image = container.querySelector('img');
    expect(image).toBeTruthy();
    if (image) fireEvent.error(image);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('AN');
  });

  it('gets the photo from the API person', () => {
    const adapted = toPerson({
      id: 'u1',
      fullName: 'Amara Nwosu',
      initials: 'AN',
      avatarUrl: PHOTO,
    } as Parameters<typeof toPerson>[0]);
    expect(adapted.photoUrl).toBe(PHOTO);
  });
});
