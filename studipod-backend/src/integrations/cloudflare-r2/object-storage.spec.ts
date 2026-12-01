import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { ConfigType } from '@nestjs/config';
import type { storageConfig } from '../../config/storage.config';
import { isStorageConfigured, ObjectStorage } from './object-storage';

type Settings = ConfigType<typeof storageConfig>;

const CONFIGURED: Settings = {
  accountId: '',
  endpoint: 'http://localhost:9090',
  accessKeyId: 'key',
  secretAccessKey: 'secret',
  privateBucket: 'private',
  publicBucket: 'public',
  publicBaseUrl: 'https://media.studipod.com/',
  signedUrlTtlSeconds: 300,
  maxUploadBytes: 10,
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('isStorageConfigured', () => {
  it('needs the endpoint, keys, public bucket and public URL', () => {
    expect(isStorageConfigured(CONFIGURED)).toBe(true);
    for (const field of [
      'endpoint',
      'accessKeyId',
      'secretAccessKey',
      'publicBucket',
      'publicBaseUrl',
    ] as const) {
      expect(isStorageConfigured({ ...CONFIGURED, [field]: '' })).toBe(false);
    }
  });

  it('needs the public URL to be an absolute http(s) URL', () => {
    for (const publicBaseUrl of ['cdn.studipod.com', 'localhost:9090/bucket', 'ftp://cdn.test']) {
      expect(isStorageConfigured({ ...CONFIGURED, publicBaseUrl })).toBe(false);
      expect(new ObjectStorage({ ...CONFIGURED, publicBaseUrl }).publicUrlOrNull('k')).toBeNull();
    }
  });
});

describe('ObjectStorage', () => {
  it('builds public URLs without a double slash and encodes each path segment', () => {
    const storage = new ObjectStorage(CONFIGURED);
    expect(storage.publicUrl('admins/a b/photo.webp')).toBe(
      'https://media.studipod.com/admins/a%20b/photo.webp',
    );
    expect(storage.publicUrlOrNull(null)).toBeNull();
    expect(new ObjectStorage({ ...CONFIGURED, publicBaseUrl: '' }).publicUrlOrNull('k')).toBeNull();
  });

  it('writes public objects to the public bucket with their type and caching', async () => {
    const send = jest.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    const storage = new ObjectStorage(CONFIGURED);
    await storage.putPublicObject({
      key: 'admins/1/photo.webp',
      body: Buffer.from('x'),
      contentType: 'image/webp',
      cacheControl: 'public, max-age=60',
    });
    const command = send.mock.calls[0]?.[0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'public',
      Key: 'admins/1/photo.webp',
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=60',
    });
    storage.onModuleDestroy();
  });

  it('deletes without throwing when storage fails', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockRejectedValue(new Error('down') as never);
    const storage = new ObjectStorage(CONFIGURED);
    await expect(storage.deletePublicObjectSafely('admins/1/old.webp')).resolves.toBeUndefined();
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(DeleteObjectCommand);
  });

  it('refuses to write when not configured, and skips deletes', async () => {
    const storage = new ObjectStorage({ ...CONFIGURED, accessKeyId: '' });
    expect(storage.isConfigured()).toBe(false);
    await expect(
      storage.putPublicObject({
        key: 'k',
        body: Buffer.from('x'),
        contentType: 'image/webp',
        cacheControl: 'no-store',
      }),
    ).rejects.toThrow('Object storage is not configured');
    await expect(storage.deletePublicObjectSafely('k')).resolves.toBeUndefined();
  });
});
