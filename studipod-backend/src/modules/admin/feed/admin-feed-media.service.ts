import { Injectable } from '@nestjs/common';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { posterContentType } from '../../file-storage/feed-media';

/** A photo or video in a post, as a moderator sees it: removed ones too, marked. */
export interface AdminMediaView {
  readonly id: string;
  readonly kind: 'photo' | 'video';
  /** Signed and short-lived; null when file storage isn't set up. */
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly alt: string | null;
  readonly isRemoved: boolean;
}

/** A reel's video: the part between `startMs` and `endMs` is what candidates see. */
export interface AdminVideoView {
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly startMs: number;
  readonly endMs: number | null;
}

export interface ContentFiles {
  readonly media: AdminMediaView[];
  readonly video: AdminVideoView | null;
}

export const NO_FILES: ContentFiles = { media: [], video: null };

interface MediaRecord {
  readonly id: string;
  readonly kind: 'PHOTO' | 'VIDEO';
  readonly fileKey: string;
  readonly contentType: string | null;
  readonly posterKey: string | null;
  readonly description: string | null;
  readonly status: string;
}

interface PostFilesRecord {
  readonly kind: string;
  readonly videoKey: string | null;
  readonly videoContentType: string | null;
  readonly posterKey: string | null;
  readonly trimStartMs: number | null;
  readonly trimEndMs: number | null;
  readonly photos: readonly MediaRecord[];
}

/**
 * Short-lived links to the photos and videos moderators review in admin Feed. The files stay
 * private; each link opens one file for a few minutes.
 */
@Injectable()
export class AdminFeedMediaService {
  constructor(private readonly storage: ObjectStorage) {}

  async content(record: PostFilesRecord, now: Date = new Date()): Promise<ContentFiles> {
    const media = await Promise.all(record.photos.map((photo) => this.media(photo, now)));
    if (record.kind !== 'REEL') return { media, video: null };
    const [url, posterUrl] = await Promise.all([
      this.link(record.videoKey, record.videoContentType ?? 'video/mp4', now),
      this.poster(record.posterKey, now),
    ]);
    return {
      media,
      video: {
        url,
        posterUrl,
        startMs: record.trimStartMs ?? 0,
        endMs: record.trimEndMs,
      },
    };
  }

  async media(record: MediaRecord, now: Date = new Date()): Promise<AdminMediaView> {
    const isVideo = record.kind === 'VIDEO';
    const [url, posterUrl] = await Promise.all([
      this.link(record.fileKey, record.contentType ?? (isVideo ? 'video/mp4' : 'image/jpeg'), now),
      this.poster(record.posterKey, now),
    ]);
    return {
      id: record.id,
      kind: isVideo ? 'video' : 'photo',
      url,
      posterUrl,
      alt: record.description,
      isRemoved: record.status === 'REMOVED',
    };
  }

  private poster(key: string | null, now: Date): Promise<string | null> {
    return key ? this.link(key, posterContentType(key), now) : Promise.resolve(null);
  }

  private async link(key: string | null, contentType: string, now: Date): Promise<string | null> {
    if (!key || !this.storage.isPrivateConfigured()) return null;
    return this.storage.signedPrivateViewUrl(key, contentType, now);
  }
}
