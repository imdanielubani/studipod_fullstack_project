import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { storageConfig } from '../config/storage.config';
import { applyDirectUploadCors, parseCorsInput } from './r2-cors.rules';

const USAGE = `Lets the webapp send feed videos straight to the private R2 bucket (a CORS rule for PUT).

Usage (after "pnpm build"), with the R2_* settings of the environment to change in .env or the shell:
  pnpm r2:cors --dry-run                   # show the rules, change nothing
  pnpm r2:cors                             # save them
  pnpm r2:cors --origin https://app.studipod.com --origin http://localhost:3100

Without --origin it allows https://appdev.studipod.com, https://app.studipod.com and
http://localhost:3100. Other CORS rules on the bucket are kept.`;

async function run(): Promise<void> {
  const logger = new Logger('r2-cors');
  const input = parseCorsInput(process.argv.slice(2));
  const envFile = resolve(process.cwd(), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const settings = storageConfig();
  if (!settings.endpoint || !settings.accessKeyId || !settings.secretAccessKey) {
    throw new Error(
      'R2_ACCOUNT_ID (or R2_ENDPOINT), R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are needed',
    );
  }
  if (!settings.privateBucket) throw new Error('R2_PRIVATE_BUCKET is needed');
  const client = new S3Client({
    region: 'auto',
    endpoint: settings.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
  });
  try {
    const rules = await applyDirectUploadCors(client, settings.privateBucket, input);
    logger.log(
      `${input.dryRun ? 'Would save' : 'Saved'} these CORS rules on ${settings.privateBucket}:\n${JSON.stringify(rules, null, 2)}`,
    );
  } finally {
    client.destroy();
  }
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const logger = new Logger('r2-cors');
    logger.error(error instanceof Error ? error.message : String(error));
    logger.log(USAGE);
    process.exitCode = 1;
  });
}
