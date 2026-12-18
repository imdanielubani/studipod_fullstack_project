import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { FeedMedia, FeedVideo } from '../../api/contract';
import { MediaGallery, MediaStrip, MediaThumb, ReelPlayer } from './feed-media-view';

const photo = (id: string, over: Partial<FeedMedia> = {}): FeedMedia => ({
  id,
  kind: 'photo',
  url: `https://files.test/${id}.webp?signed=1`,
  posterUrl: null,
  alt: null,
  isRemoved: false,
  ...over,
});

const reel: FeedVideo = {
  url: 'https://files.test/reel.mp4?signed=1',
  posterUrl: 'https://files.test/reel-cover.jpg?signed=1',
  startMs: 4000,
  endMs: 9000,
};

describe('MediaStrip', () => {
  it('shows up to four tiles, then how many more there are', () => {
    const media = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => photo(id));
    render(<MediaStrip media={media} video={null} onOpen={() => {}} />);

    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('marks removed photos and opens the preview', () => {
    const onOpen = vi.fn();
    render(<MediaStrip media={[photo('a', { isRemoved: true })]} video={null} onOpen={onOpen} />);

    expect(screen.getByText('Removed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open photo 1/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows one cover tile for a reel', () => {
    render(<MediaStrip media={[]} video={reel} onOpen={() => {}} />);

    expect(screen.getByRole('button', { name: /open video 1/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Reel cover' })).toHaveAttribute('src', reel.posterUrl);
  });

  it('renders nothing without media', () => {
    const { container } = render(<MediaStrip media={[]} video={null} onOpen={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ReelPlayer', () => {
  it('starts at the start of the shared part and stops at its end', () => {
    render(<ReelPlayer video={reel} />);
    const video = screen.getByLabelText('The reel') as HTMLVideoElement;
    const pause = vi.spyOn(video, 'pause').mockImplementation(() => {});

    expect(video).toHaveAttribute('src', reel.url);
    expect(video).toHaveAttribute('poster', reel.posterUrl);
    expect(video.muted).toBe(true);

    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(4);

    video.currentTime = 9.2;
    fireEvent.timeUpdate(video);
    expect(pause).toHaveBeenCalled();
    expect(video.currentTime).toBe(4);
  });

  it('says so when the video file is missing', () => {
    render(<ReelPlayer video={{ ...reel, url: null }} />);
    expect(screen.getByText('No video file')).toBeInTheDocument();
  });
});

describe('MediaGallery', () => {
  it('lists every photo with its description', () => {
    render(
      <MediaGallery
        media={[photo('a', { alt: 'Exam timetable' }), photo('b', { isRemoved: true })]}
      />,
    );

    expect(screen.getByRole('img', { name: 'Exam timetable' })).toBeInTheDocument();
    expect(screen.getByText(/Photo 1 of 2 · “Exam timetable”/)).toBeInTheDocument();
    expect(screen.getByText(/Photo 2 of 2 · Removed · No description/)).toBeInTheDocument();
  });

  it('shows a placeholder when a link has run out', () => {
    render(<MediaGallery media={[photo('a', { alt: 'Notes' })]} />);
    fireEvent.error(screen.getByRole('img', { name: 'Notes' }));
    expect(screen.getByText('Couldn’t load')).toBeInTheDocument();
  });
});

describe('MediaThumb', () => {
  it('falls back to the icon without a link', () => {
    const { container } = render(<MediaThumb src={null} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
