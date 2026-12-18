import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { storageConfig } from '../../config/storage.config';

type StorageSettings = ConfigType<typeof storageConfig>;

export interface PublicObject {
  readonly key: string;
  readonly body: Buffer;
  readonly contentType: string;
  /** Objects are written under a new key when they change, so they can be cached for good. */
  readonly cacheControl: string;
}

export interface PrivateObject {
  readonly key: string;
  readonly body: Buffer;
  readonly contentType: string;
}

/** A short-lived link to a private object. */
export interface SignedLink {
  /** Shows the file in the browser. */
  readonly url: string;
  /** Saves the file under its name instead of showing it. */
  readonly downloadUrl: string;
  readonly expiresAt: Date;
}

/**
 * `Content-Disposition` for a private file opened in the browser: shown in place (images and
 * PDFs), saved under its own name. The plain-ASCII name is for old browsers.
 */
export function inlineDisposition(fileName: string): string {
  return contentDisposition('inline', fileName);
}

/** The same, as a download: the browser saves the file instead of showing it. */
export function attachmentDisposition(fileName: string): string {
  return contentDisposition('attachment', fileName);
}

function contentDisposition(type: 'inline' | 'attachment', fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/** True for an absolute http(s) URL, so links built from it are valid in browsers. */
export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/** True when everything needed to write to the public bucket and link to it is set. */
export function isStorageConfigured(settings: StorageSettings): boolean {
  return Boolean(
    settings.endpoint &&
    settings.accessKeyId &&
    settings.secretAccessKey &&
    settings.publicBucket &&
    isHttpUrl(settings.publicBaseUrl),
  );
}

/**
 * Cloudflare R2 (S3-compatible) object storage. Locally the same code talks to
 * the S3Mock container from docker-compose.yml. Not configured means uploads are
 * refused with a clear error; the rest of the API keeps working.
 */
@Injectable()
export class ObjectStorage implements OnModuleDestroy {
  private readonly logger = new Logger(ObjectStorage.name);
  private readonly client: S3Client | null;

  constructor(@Inject(storageConfig.KEY) private readonly settings: StorageSettings) {
    this.client = isStorageConfigured(settings)
      ? new S3Client({
          region: 'auto',
          endpoint: settings.endpoint,
          // Path-style URLs work on R2 and on local S3 emulators alike.
          forcePathStyle: true,
          credentials: {
            accessKeyId: settings.accessKeyId,
            secretAccessKey: settings.secretAccessKey,
          },
        })
      : null;
    if (settings.publicBaseUrl && !isHttpUrl(settings.publicBaseUrl)) {
      this.logger.warn(
        'R2_PUBLIC_BASE_URL is not an absolute http(s) URL; profile photos are turned off.',
      );
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  /** Private files (message attachments) need the private bucket as well. */
  isPrivateConfigured(): boolean {
    return this.client !== null && Boolean(this.settings.privateBucket);
  }

  async putPrivateObject(object: PrivateObject): Promise<void> {
    await this.requireClient().send(
      new PutObjectCommand({
        Bucket: this.settings.privateBucket,
        Key: object.key,
        Body: object.body,
        ContentType: object.contentType,
        CacheControl: 'private, max-age=0, no-store',
      }),
    );
  }

  /** Deletes without failing the caller, like deletePublicObjectSafely. */
  async deletePrivateObjectSafely(key: string): Promise<void> {
    if (!this.client || !this.settings.privateBucket) return;
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.settings.privateBucket, Key: key }),
      );
    } catch (error: unknown) {
      this.logger.warn(
        `Could not delete private object ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Signed GET links to a private object: one that shows it and one that downloads it. Links are signed at the start of a fixed window
   * (STORAGE_SIGNED_URL_TTL_SECONDS long) and last two windows, so the same file has the same
   * link for the whole window (browsers can cache it) and every link given out still works
   * for at least one window.
   */
  async signedPrivateUrl(
    key: string,
    file: { readonly fileName: string; readonly contentType: string },
    now: Date = new Date(),
  ): Promise<SignedLink> {
    const windowMs = this.settings.signedUrlTtlSeconds * 1000;
    const signingDate = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
    const expiresIn = this.settings.signedUrlTtlSeconds * 2;
    const sign = (disposition: string) =>
      getSignedUrl(
        this.requireClient(),
        new GetObjectCommand({
          Bucket: this.settings.privateBucket,
          Key: key,
          ResponseContentType: file.contentType,
          ResponseContentDisposition: disposition,
        }),
        { expiresIn, signingDate },
      );
    const [url, downloadUrl] = await Promise.all([
      sign(inlineDisposition(file.fileName)),
      sign(attachmentDisposition(file.fileName)),
    ]);
    return { url, downloadUrl, expiresAt: new Date(signingDate.getTime() + expiresIn * 1000) };
  }

  /**
   * One signed link that shows a private object in the page (feed photos and videos). Same
   * fixed windows as signedPrivateUrl, so a file keeps the same link (and the browser's cached
   * copy) for a whole window. Videos stream from it with range requests.
   */
  async signedPrivateViewUrl(
    key: string,
    contentType: string,
    now: Date = new Date(),
  ): Promise<string> {
    const windowMs = this.settings.signedUrlTtlSeconds * 1000;
    const signingDate = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
    return getSignedUrl(
      this.requireClient(),
      new GetObjectCommand({
        Bucket: this.settings.privateBucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: 'inline',
        ResponseCacheControl: 'private, max-age=300',
      }),
      { expiresIn: this.settings.signedUrlTtlSeconds * 2, signingDate },
    );
  }

  /**
   * One signed download link to a private object that lasts `expiresInSeconds` (at most 7 days,
   * the S3 limit). Used for the emailed Download your data link. The link carries only the
   * object key and signature, never the file's contents.
   */
  async signedPrivateDownloadUrl(
    key: string,
    file: { readonly fileName: string; readonly contentType: string },
    expiresInSeconds: number,
    now: Date = new Date(),
  ): Promise<{ readonly url: string; readonly expiresAt: Date }> {
    const url = await getSignedUrl(
      this.requireClient(),
      new GetObjectCommand({
        Bucket: this.settings.privateBucket,
        Key: key,
        ResponseContentType: file.contentType,
        ResponseContentDisposition: attachmentDisposition(file.fileName),
      }),
      { expiresIn: expiresInSeconds, signingDate: now },
    );
    return { url, expiresAt: new Date(now.getTime() + expiresInSeconds * 1000) };
  }

  async putPublicObject(object: PublicObject): Promise<void> {
    await this.requireClient().send(
      new PutObjectCommand({
        Bucket: this.settings.publicBucket,
        Key: object.key,
        Body: object.body,
        ContentType: object.contentType,
        CacheControl: object.cacheControl,
      }),
    );
  }

  /** Deletes without failing the caller: a leftover object is harmless, a failed request is not. */
  async deletePublicObjectSafely(key: string): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.settings.publicBucket, Key: key }),
      );
    } catch (error: unknown) {
      this.logger.warn(
        `Could not delete public object ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** The browser-facing URL of a public object. */
  publicUrl(key: string): string {
    const base = this.settings.publicBaseUrl.replace(/\/+$/, '');
    return `${base}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  /** The URL for a stored key, or null when there is no key or no valid public base URL. */
  publicUrlOrNull(key: string | null): string | null {
    return key && isHttpUrl(this.settings.publicBaseUrl) ? this.publicUrl(key) : null;
  }

  onModuleDestroy(): void {
    this.client?.destroy();
  }

  private requireClient(): S3Client {
    if (!this.client) throw new Error('Object storage is not configured');
    return this.client;
  }
}
