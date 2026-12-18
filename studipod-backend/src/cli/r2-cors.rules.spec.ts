import {
  GetBucketCorsCommand,
  PutBucketCorsCommand,
  type CORSRule,
  type S3Client,
} from '@aws-sdk/client-s3';
import {
  applyDirectUploadCors,
  DIRECT_UPLOAD_ORIGINS,
  directUploadCorsRule,
  mergeCorsRules,
  parseCorsInput,
} from './r2-cors.rules';

const READ_RULE: CORSRule = { AllowedOrigins: ['*'], AllowedMethods: ['GET'], AllowedHeaders: [] };

/** A storage client that answers GetBucketCors with `existing` (or an error) and records calls. */
function client(existing: CORSRule[] | Error) {
  const send = jest.fn((command: unknown) => {
    if (command instanceof GetBucketCorsCommand) {
      return existing instanceof Error
        ? Promise.reject(existing)
        : Promise.resolve({ CORSRules: existing });
    }
    return Promise.resolve({});
  });
  return { send } as unknown as Pick<S3Client, 'send'> & { send: jest.Mock };
}

describe('parseCorsInput', () => {
  it('uses the webapp sites by default', () => {
    expect(parseCorsInput([])).toEqual({ origins: [...DIRECT_UPLOAD_ORIGINS], dryRun: false });
  });

  it('takes origins and a dry run, without repeats', () => {
    expect(
      parseCorsInput([
        '--origin',
        'https://app.studipod.com/',
        '--origin',
        'https://app.studipod.com',
        '--dry-run',
      ]),
    ).toEqual({ origins: ['https://app.studipod.com'], dryRun: true });
  });

  it('refuses anything that is not an origin', () => {
    expect(() => parseCorsInput(['--origin', 'app.studipod.com'])).toThrow('not a web address');
    expect(() => parseCorsInput(['--origin', 'ftp://files.test'])).toThrow('https://');
    expect(() => parseCorsInput(['--origin', 'https://app.studipod.com/feed'])).toThrow(
      'origin only',
    );
    expect(() => parseCorsInput(['--bucket', 'x'])).toThrow();
  });
});

describe('mergeCorsRules', () => {
  it('replaces the rule saved before and keeps every other rule', () => {
    const old = directUploadCorsRule(['https://old.test']);
    const rule = directUploadCorsRule(['https://app.studipod.com']);
    expect(mergeCorsRules([READ_RULE, old], rule)).toEqual([READ_RULE, rule]);
    expect(mergeCorsRules(mergeCorsRules([], rule), rule)).toEqual([rule]);
  });
});

describe('applyDirectUploadCors', () => {
  it('saves the merged rules on the bucket', async () => {
    const storage = client([READ_RULE]);
    const rules = await applyDirectUploadCors(storage, 'studipod-private', {
      origins: ['https://app.studipod.com'],
      dryRun: false,
    });
    expect(rules).toEqual([
      READ_RULE,
      {
        AllowedOrigins: ['https://app.studipod.com'],
        AllowedMethods: ['PUT'],
        AllowedHeaders: ['content-type'],
        ExposeHeaders: ['ETag'],
        MaxAgeSeconds: 3600,
      },
    ]);
    const put = (storage.send.mock.calls as unknown[][])[1]?.[0] as PutBucketCorsCommand;
    expect(put).toBeInstanceOf(PutBucketCorsCommand);
    expect(put.input).toEqual({
      Bucket: 'studipod-private',
      CORSConfiguration: { CORSRules: rules },
    });
  });

  it('starts from nothing when the bucket has no rules, and changes nothing in a dry run', async () => {
    const storage = client(Object.assign(new Error('none'), { name: 'NoSuchCORSConfiguration' }));
    const rules = await applyDirectUploadCors(storage, 'b', {
      origins: ['http://localhost:3100'],
      dryRun: true,
    });
    expect(rules).toHaveLength(1);
    expect(storage.send).toHaveBeenCalledTimes(1);
  });

  it('stops on any other storage error', async () => {
    const storage = client(new Error('Access Denied'));
    await expect(
      applyDirectUploadCors(storage, 'b', { origins: ['https://a.test'], dryRun: false }),
    ).rejects.toThrow('Access Denied');
    expect(storage.send).toHaveBeenCalledTimes(1);
  });
});
