import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { PostMedia } from '@/features/feed/components/post/post-media';
import type { FeedMedia } from '@/features/feed/lib/types';
import { messages } from '@/i18n/messages';

const PHOTOS: readonly FeedMedia[] = [
  { kind: 'photo', id: 'a', src: '/images/feed/study-table.webp', alt: 'First photo' },
  { kind: 'photo', id: 'b', src: '/images/feed/oral-practice.webp', alt: 'Second photo' },
  { kind: 'photo', id: 'c', src: '/images/feed/diabetes-card.webp', alt: 'Third photo' },
];

const VIDEO: readonly FeedMedia[] = [
  {
    kind: 'video',
    id: 'v',
    poster: '/images/feed/oral-practice.webp',
    alt: 'A short reel',
    duration: '0:42',
    isReel: true,
  },
];

const t = messages.Feed.PostCard;

function renderMedia(media: readonly FeedMedia[], onOpen?: () => void) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
      <PostMedia media={media} aspect="4:5" onOpen={onOpen} />
    </NextIntlClientProvider>,
  );
}

/** jsdom has no layout: give the track a width and record where it is asked to scroll. */
function fakeTrack(width: number) {
  const track = screen.getByRole('region').firstElementChild as HTMLDivElement;
  Object.defineProperty(track, 'clientWidth', { value: width, configurable: true });
  const scrollTo = vi.fn();
  track.scrollTo = scrollTo as unknown as typeof track.scrollTo;
  track.setPointerCapture = vi.fn();
  return { track, scrollTo };
}

function drag(track: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(track, { pointerType: 'mouse', button: 0, clientX: from, pointerId: 1 });
  fireEvent.pointerMove(track, { pointerType: 'mouse', clientX: (from + to) / 2, pointerId: 1 });
  fireEvent.pointerMove(track, { pointerType: 'mouse', clientX: to, pointerId: 1 });
  fireEvent.pointerUp(track, { pointerType: 'mouse', clientX: to, pointerId: 1 });
}

const pager = (index: number) =>
  t.pager.replace('{index}', String(index)).replace('{total}', String(PHOTOS.length));

describe('PostMedia', () => {
  it('moves one photo when dragged with a mouse, either way', () => {
    renderMedia(PHOTOS);
    const { track, scrollTo } = fakeTrack(400);
    expect(screen.getByText(pager(1))).toBeTruthy();

    drag(track, 350, 100);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 400, behavior: 'smooth' });
    expect(screen.getByText(pager(2))).toBeTruthy();

    drag(track, 100, 350);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' });
    expect(screen.getByText(pager(1))).toBeTruthy();
  });

  it('settles back on the same photo after a short drag', () => {
    renderMedia(PHOTOS);
    const { track, scrollTo } = fakeTrack(400);
    drag(track, 200, 170);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' });
    expect(screen.getByText(pager(1))).toBeTruthy();
  });

  it('does not open the post at the end of a drag, but does on a plain click', () => {
    const onOpen = vi.fn();
    renderMedia(PHOTOS, onOpen);
    const { track } = fakeTrack(400);
    drag(track, 350, 100);
    fireEvent.click(screen.getAllByRole('button', { name: t.openPhoto })[0]!);
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('button', { name: t.openPhoto })[0]!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('opens the post when a video or reel is clicked, while its controls still work', () => {
    const onOpen = vi.fn();
    renderMedia(VIDEO, onOpen);
    fireEvent.click(screen.getByRole('button', { name: t.pause }));
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t.play })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: t.openPhoto }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
