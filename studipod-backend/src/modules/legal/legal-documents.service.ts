import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { isLegalKey } from './legal.constants';
import { documentNotFound } from './legal.errors';
import { etagOf, legalOrder, type LegalDocumentView, type LegalSummaryView } from './legal-views';

/** What candidates read: the newest published version of each document. Never a draft. */
@Injectable()
export class LegalDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<{ items: LegalSummaryView[]; etag: string }> {
    const documents = await this.prisma.legalDocument.findMany({
      select: {
        key: true,
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          select: { version: true, title: true, publishedAt: true },
        },
      },
    });
    const items = documents
      .filter((document) => isLegalKey(document.key) && document.versions[0])
      .sort((a, b) => legalOrder(a.key) - legalOrder(b.key))
      .map((document) => {
        const latest = document.versions[0]!;
        return {
          key: document.key,
          title: latest.title,
          version: latest.version,
          publishedAt: latest.publishedAt.toISOString(),
        };
      });
    return { items, etag: etagOf(['list', ...items.map((i) => `${i.key}:${i.version}`)]) };
  }

  async get(key: string): Promise<{ document: LegalDocumentView; etag: string }> {
    const latest = isLegalKey(key)
      ? await this.prisma.legalDocumentVersion.findFirst({
          where: { documentKey: key },
          orderBy: { version: 'desc' },
          select: { version: true, title: true, body: true, publishedAt: true },
        })
      : null;
    if (!latest) throw documentNotFound();
    return {
      document: {
        key,
        title: latest.title,
        version: latest.version,
        publishedAt: latest.publishedAt.toISOString(),
        body: latest.body,
      },
      etag: etagOf(['document', key, String(latest.version)]),
    };
  }
}
