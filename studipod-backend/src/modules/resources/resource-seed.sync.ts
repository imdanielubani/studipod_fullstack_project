import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { detectBuffer, matchesFileType } from './resource-file';
import { RESOURCE_SEED_DIR, RESOURCE_SEEDS, type ResourceSeed } from './resource-seed';
import { FILE_TYPE_CONTENT_TYPES, FILE_TYPE_TO_DB } from './resources.constants';

/**
 * Adds the StudiPod team study documents to the Resource library when they aren't there:
 * uploads each file to the private bucket (when it is missing) and creates its row by its
 * seed key. Never changes or brings back a seeded resource an administrator edited, removed
 * or deleted (a deleted one comes back only if its row is gone). Skipped, with a log, when
 * private storage isn't set up. Idempotent and safe when several replicas start together.
 */
@Injectable()
export class ResourceSeedSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(ResourceSeedSync.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.sync();
    } catch (error: unknown) {
      // Starting the app matters more than the starter documents; the next start retries.
      this.logger.warn(`Seed resources not added: ${(error as Error).message}`);
    }
  }

  async sync(directory = join(process.cwd(), ...RESOURCE_SEED_DIR)): Promise<number> {
    if (!this.storage.isPrivateConfigured()) {
      this.logger.log('Seed resources skipped: private file storage is not set up');
      return 0;
    }
    const existing = new Set(
      (
        await this.prisma.resource.findMany({
          where: { seedKey: { in: RESOURCE_SEEDS.map((seed) => seed.key) } },
          select: { seedKey: true },
        })
      ).map((row) => row.seedKey),
    );
    let added = 0;
    for (const seed of RESOURCE_SEEDS) {
      if (existing.has(seed.key)) continue;
      if (await this.add(seed, directory)) added += 1;
    }
    if (added > 0) this.logger.log(`Added ${added} seed resource(s)`);
    return added;
  }

  private async add(seed: ResourceSeed, directory: string): Promise<boolean> {
    if (!(await this.scopeExists(seed))) {
      this.logger.log(`Seed resource ${seed.key} skipped: its exam or category is missing`);
      return false;
    }
    const body = await readFile(join(directory, seed.file));
    if (!matchesFileType(seed.type, await detectBuffer(body))) {
      this.logger.warn(`Seed resource ${seed.key} skipped: the file is not a ${seed.type}`);
      return false;
    }
    const fileKey = `resources/studipod/seed/${seed.file}`;
    const contentType = FILE_TYPE_CONTENT_TYPES[seed.type];
    const stored = await this.storage.headPrivateObject(fileKey);
    if (stored?.sizeBytes !== body.length) {
      await this.storage.putPrivateObject({ key: fileKey, body, contentType });
    }
    const { count } = await this.prisma.resource.createMany({
      data: [
        {
          seedKey: seed.key,
          title: seed.title,
          description: seed.description,
          examId: seed.examId ?? null,
          categoryId: seed.categoryId ?? null,
          uploaderId: null,
          addedById: null,
          fileKey,
          fileType: FILE_TYPE_TO_DB[seed.type],
          contentType,
          sizeBytes: body.length,
          originalFileName: seed.file,
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  private async scopeExists(seed: ResourceSeed): Promise<boolean> {
    if (seed.examId) {
      return (await this.prisma.catalogueExam.count({ where: { id: seed.examId } })) === 1;
    }
    if (seed.categoryId) {
      return (
        (await this.prisma.catalogueProfessionGroup.count({ where: { id: seed.categoryId } })) === 1
      );
    }
    return false;
  }
}
