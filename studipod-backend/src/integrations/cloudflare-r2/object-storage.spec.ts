import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ConfigType } from '@nestjs/config';
import type { storageConfig } from '../../config/storage.config';
import {
  attachmentDisposition,
  inlineDisposition,
  isStorageConfigured,
  ObjectStorage,
} from './object-storage';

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

  it('keeps private files in the private bucket, never cached', async () => {
    const send = jest.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    const storage = new ObjectStorage(CONFIGURED);
    expect(storage.isPrivateConfigured()).toBe(true);
    await storage.putPrivateObject({
      key: 'messages/c/1.pdf',
      body: Buffer.from('%PDF-'),
      contentType: 'application/pdf',
    });
    expect((send.mock.calls[0]?.[0] as PutObjectCommand).input).toMatchObject({
      Bucket: 'private',
      Key: 'messages/c/1.pdf',
      CacheControl: 'private, max-age=0, no-store',
    });
    await storage.deletePrivateObjectSafely('messages/c/1.pdf');
    expect((send.mock.calls[1]?.[0] as DeleteObjectCommand).input).toEqual({
      Bucket: 'private',
      Key: 'messages/c/1.pdf',
    });
    expect(new ObjectStorage({ ...CONFIGURED, privateBucket: '' }).isPrivateConfigured()).toBe(
      false,
    );
  });

  it('signs the same private link for a whole window, valid for at least one more', async () => {
    const storage = new ObjectStorage(CONFIGURED);
    const file = { fileName: 'notes.pdf', contentType: 'application/pdf' };
    const early = await storage.signedPrivateUrl('messages/c/1.pdf', file, new Date(1_000_000));
    const late = await storage.signedPrivateUrl('messages/c/1.pdf', file, new Date(1_199_000));
    expect(late.url).toBe(early.url);
    expect(early.expiresAt.toISOString()).toBe(new Date(1_500_000).toISOString());
    const url = new URL(early.url);
    expect(url.pathname).toBe('/private/messages/c/1.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('response-content-disposition')).toBe(
      inlineDisposition('notes.pdf'),
    );
    const download = new URL(early.downloadUrl);
    expect(download.pathname).toBe('/private/messages/c/1.pdf');
    expect(download.searchParams.get('response-content-disposition')).toBe(
      attachmentDisposition('notes.pdf'),
    );
  });

  it('lets the browser cache a feed video for as long as its link works', async () => {
    const storage = new ObjectStorage(CONFIGURED);
    const early = await storage.signedPrivateViewUrl(
      'feed/u/1.mp4',
      'video/mp4',
      new Date(1_000_000),
    );
    const late = await storage.signedPrivateViewUrl(
      'feed/u/1.mp4',
      'video/mp4',
      new Date(1_199_000),
    );
    expect(late).toBe(early);
    const url = new URL(early);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('response-cache-control')).toBe('private, max-age=600');
    expect(url.searchParams.get('response-content-type')).toBe('video/mp4');
  });

  it('names files safely for every browser', () => {
    expect(inlineDisposition('Résumé "final".pdf')).toBe(
      `inline; filename="R_sum_ _final_.pdf"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%22final%22.pdf`,
    );
    expect(attachmentDisposition('Résumé "final".pdf')).toBe(
      `attachment; filename="R_sum_ _final_.pdf"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%22final%22.pdf`,
    );
  });
});

describe('ObjectStorage direct uploads', () => {
  it('signs a PUT link bound to the type and exact size, with no body checksum', async () => {
    const storage = new ObjectStorage(CONFIGURED);
    const now = new Date('2026-12-18T10:00:00.000Z');
    const link = await storage.signedPrivateUploadUrl(
      { key: 'feed/u/clip.mp4', contentType: 'video/mp4', sizeBytes: 1234 },
      900,
      now,
    );
    const url = new URL(link.url);
    expect(url.pathname).toBe('/private/feed/u/clip.mp4');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    // A checksum of the empty body would make storage refuse the real file.
    expect([...url.searchParams.keys()].some((name) => /checksum/i.test(name))).toBe(false);
    expect(link.url).not.toContain('secret');
    expect(link.expiresAt.toISOString()).toBe('2026-12-18T10:15:00.000Z');
    storage.onModuleDestroy();
  });

  it('refuses to sign without storage', async () => {
    const storage = new ObjectStorage({ ...CONFIGURED, endpoint: '' });
    await expect(
      storage.signedPrivateUploadUrl({ key: 'k', contentType: 'video/mp4', sizeBytes: 1 }, 60),
    ).rejects.toThrow('not configured');
  });

  it('reads the size and type of a private object, or null when it is missing', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({ ContentLength: 42, ContentType: 'video/mp4' } as never)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NotFound' }) as never)
      .mockRejectedValueOnce(
        Object.assign(new Error('gone'), { $metadata: { httpStatusCode: 404 } }) as never,
      )
      .mockRejectedValueOnce(new Error('network down') as never);
    const storage = new ObjectStorage(CONFIGURED);
    await expect(storage.headPrivateObject('feed/u/a.mp4')).resolves.toEqual({
      sizeBytes: 42,
      contentType: 'video/mp4',
    });
    const command = send.mock.calls[0]?.[0] as HeadObjectCommand;
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command.input).toEqual({ Bucket: 'private', Key: 'feed/u/a.mp4' });
    await expect(storage.headPrivateObject('k')).resolves.toEqual({
      sizeBytes: 0,
      contentType: null,
    });
    await expect(storage.headPrivateObject('k')).resolves.toBeNull();
    await expect(storage.headPrivateObject('k')).resolves.toBeNull();
    await expect(storage.headPrivateObject('k')).rejects.toThrow('network down');
    storage.onModuleDestroy();
  });

  it('reads a byte range of a private object', async () => {
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({
        Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([1, 2, 3])) },
      } as never)
      .mockResolvedValueOnce({} as never);
    const storage = new ObjectStorage(CONFIGURED);
    await expect(storage.readPrivateObjectRange('feed/u/a.mp4', 10, 12)).resolves.toEqual(
      Buffer.from([1, 2, 3]),
    );
    const command = send.mock.calls[0]?.[0] as GetObjectCommand;
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toEqual({ Bucket: 'private', Key: 'feed/u/a.mp4', Range: 'bytes=10-12' });
    await expect(storage.readPrivateObjectRange('k', 0, 1)).resolves.toEqual(Buffer.alloc(0));
    storage.onModuleDestroy();
  });
});
