import {
  coverFileOf,
  decodePositionCursor,
  encodePositionCursor,
  normaliseTitle,
  notOwned,
  uniqueInOrder,
  type CoverSource,
} from './feed-collections.rules';

const reel: CoverSource = {
  kind: 'REEL',
  videoKey: 'feed/u/reel.mp4',
  videoContentType: 'video/quicktime',
  posterKey: 'feed/u/reel.jpg',
  photos: [],
};

const post = (photos: CoverSource['photos']): CoverSource => ({
  kind: 'POST',
  videoKey: null,
  videoContentType: null,
  posterKey: null,
  photos,
});

describe('collection rules', () => {
  it('trims titles and folds runs of spaces', () => {
    expect(normaliseTitle('  Physics   notes ')).toBe('Physics notes');
  });

  it('keeps the first place of a post sent twice', () => {
    expect(uniqueInOrder(['b', 'a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
  });

  it('names the posts that are not the candidate’s own', () => {
    expect(notOwned(['a', 'b', 'c'], ['a', 'c'])).toEqual(['b']);
    expect(notOwned([], ['a'])).toEqual([]);
  });

  it('round-trips page cursors and refuses ones we did not make', () => {
    expect(decodePositionCursor(encodePositionCursor(30))).toBe(30);
    expect(decodePositionCursor(undefined)).toBeNull();
    expect(decodePositionCursor('bm9wZQ')).toBeNull();
    expect(decodePositionCursor(Buffer.from('p|-1').toString('base64url'))).toBeNull();
    expect(decodePositionCursor(Buffer.from('p|1.5').toString('base64url'))).toBeNull();
  });

  describe('cover', () => {
    it('is a reel’s video with its cover still', () => {
      expect(coverFileOf(reel)).toEqual({
        kind: 'video',
        key: 'feed/u/reel.mp4',
        contentType: 'video/quicktime',
        posterKey: 'feed/u/reel.jpg',
      });
    });

    it('is a post’s first photo or video', () => {
      expect(
        coverFileOf(
          post([
            { kind: 'PHOTO', fileKey: 'one.jpg', contentType: null, posterKey: null },
            { kind: 'VIDEO', fileKey: 'two.mp4', contentType: 'video/mp4', posterKey: 'two.jpg' },
          ]),
        ),
      ).toEqual({ kind: 'photo', key: 'one.jpg', contentType: 'image/jpeg', posterKey: null });
      expect(
        coverFileOf(
          post([{ kind: 'VIDEO', fileKey: 'two.mp4', contentType: null, posterKey: 'two.jpg' }]),
        ),
      ).toEqual({ kind: 'video', key: 'two.mp4', contentType: 'video/mp4', posterKey: 'two.jpg' });
    });

    it('is none for words only, a reel without a video, or no post', () => {
      expect(coverFileOf(post([]))).toBeNull();
      expect(coverFileOf({ ...reel, videoKey: null })).toBeNull();
      expect(coverFileOf(null)).toBeNull();
    });
  });
});
