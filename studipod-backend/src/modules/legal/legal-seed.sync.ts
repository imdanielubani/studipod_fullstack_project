import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { LEGAL_SEED } from './legal-seed';
import { LEGAL_KEYS } from './legal.constants';

/**
 * Adds any legal document that doesn't exist yet, with its starting text as both the draft
 * and version 1. Existing documents are never touched. Idempotent and safe when several
 * replicas start together.
 */
@Injectable()
export class LegalSeedSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(LegalSeedSync.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sync();
  }

  async sync(): Promise<void> {
    const existing = new Set(
      (await this.prisma.legalDocument.findMany({ select: { key: true } })).map((d) => d.key),
    );
    const missing = LEGAL_KEYS.filter((key) => !existing.has(key));
    if (missing.length === 0) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.legalDocument.createMany({
        data: missing.map((key) => ({
          key,
          draftTitle: LEGAL_SEED[key].title,
          draftBody: LEGAL_SEED[key].body,
        })),
        skipDuplicates: true,
      });
      await tx.legalDocumentVersion.createMany({
        data: missing.map((key) => ({
          documentKey: key,
          version: 1,
          title: LEGAL_SEED[key].title,
          body: LEGAL_SEED[key].body,
        })),
        skipDuplicates: true,
      });
    });
    this.logger.log(`Added ${missing.length} legal document(s): ${missing.join(', ')}`);
  }
}
