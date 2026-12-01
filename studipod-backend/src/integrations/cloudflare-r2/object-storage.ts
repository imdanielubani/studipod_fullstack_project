import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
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
