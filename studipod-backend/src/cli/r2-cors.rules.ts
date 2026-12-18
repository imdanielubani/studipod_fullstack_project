import { parseArgs } from 'node:util';
import {
  GetBucketCorsCommand,
  PutBucketCorsCommand,
  type CORSRule,
  type S3Client,
} from '@aws-sdk/client-s3';

/** The webapp sites that send feed videos straight to the private bucket. */
export const DIRECT_UPLOAD_ORIGINS = [
  'https://appdev.studipod.com',
  'https://app.studipod.com',
  'http://localhost:3100',
] as const;

const PUT_METHODS = ['PUT'];
const PUT_HEADERS = ['content-type'];
/** Browsers cache the preflight answer this long. */
const PREFLIGHT_MAX_AGE_SECONDS = 3600;

export interface CorsCommandInput {
  readonly origins: readonly string[];
  readonly dryRun: boolean;
}

/** An origin is scheme, host and port only: no path, query or trailing slash. */
function toOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`"${value}" is not a web address`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`"${value}" must start with https:// or http://`);
  }
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error(`"${value}" must be an origin only, like https://app.studipod.com`);
  }
  return url.origin;
}

/** Reads `--origin <url>` (repeatable; the webapp sites when left out) and `--dry-run`. */
export function parseCorsInput(argv: readonly string[]): CorsCommandInput {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      origin: { type: 'string', multiple: true },
      'dry-run': { type: 'boolean', default: false },
    },
    strict: true,
  });
  const origins = (values.origin ?? [...DIRECT_UPLOAD_ORIGINS]).map(toOrigin);
  return { origins: [...new Set(origins)], dryRun: values['dry-run'] ?? false };
}

/** The rule that lets those sites PUT a file with its Content-Type to a presigned link. */
export function directUploadCorsRule(origins: readonly string[]): CORSRule {
  return {
    AllowedOrigins: [...origins],
    AllowedMethods: [...PUT_METHODS],
    AllowedHeaders: [...PUT_HEADERS],
    ExposeHeaders: ['ETag'],
    MaxAgeSeconds: PREFLIGHT_MAX_AGE_SECONDS,
  };
}

const sameList = (a: readonly string[] | undefined, b: readonly string[]): boolean =>
  (a ?? []).length === b.length &&
  (a ?? []).every((item, index) => item.toLowerCase() === b[index]?.toLowerCase());

/**
 * The bucket's rules with ours in place: rules this command wrote before (PUT with only
 * Content-Type) are replaced, every other rule is kept as it is. Running it twice changes
 * nothing.
 */
export function mergeCorsRules(existing: readonly CORSRule[], rule: CORSRule): CORSRule[] {
  const others = existing.filter(
    (item) =>
      !(sameList(item.AllowedMethods, PUT_METHODS) && sameList(item.AllowedHeaders, PUT_HEADERS)),
  );
  return [...others, rule];
}

function isNoCorsConfiguration(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return error.name === 'NoSuchCORSConfiguration' || status === 404;
}

/**
 * Reads the bucket's CORS rules, puts ours in, and (unless a dry run) saves them with
 * PutBucketCors, which replaces the whole set. Returns the rules saved (or that would be).
 */
export async function applyDirectUploadCors(
  client: Pick<S3Client, 'send'>,
  bucket: string,
  input: CorsCommandInput,
): Promise<CORSRule[]> {
  let existing: CORSRule[] = [];
  try {
    const current = await client.send(new GetBucketCorsCommand({ Bucket: bucket }));
    existing = current.CORSRules ?? [];
  } catch (error: unknown) {
    if (!isNoCorsConfiguration(error)) throw error;
  }
  const rules = mergeCorsRules(existing, directUploadCorsRule(input.origins));
  if (!input.dryRun) {
    await client.send(
      new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: rules } }),
    );
  }
  return rules;
}
