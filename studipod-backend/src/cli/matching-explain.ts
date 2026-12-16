import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { RootConfigModule } from '../config/root-config.module';
import { DatabaseModule } from '../database/database.module';
import { PrismaService } from '../database/prisma.service';
import { CatalogueModule } from '../modules/catalogue/catalogue.module';
import { CatalogueStore } from '../modules/catalogue/catalogue-store.service';
import { scoreContext } from '../modules/matching/match-reasons';
import {
  explainDirection,
  formatExplanation,
  type ExplainPerson,
  type PairFacts,
} from '../modules/matching/match-explain';
import { examIdsOf } from '../modules/matching/match-score';
import {
  MatchingPoolService,
  fullName,
  type CandidateAnswers,
} from '../modules/matching/matching-pool.service';
import { MatchingModule } from '../modules/matching/matching.module';
import { MatchingSettingsService } from '../modules/matching/matching-settings.service';
import { parseEmails } from './matching-explain.input';

const USAGE = `Explains, both ways, whether two candidates see each other in Find partners › Discover
with nothing filtered: every check, the score factor by factor, and the first reason one is hidden.
Read only: it changes nothing and never prints tokens or request notes.

Usage (after "pnpm build", with the database running):
  npm run matching:explain -- amara.okafor@example.com kwame.mensah@example.com`;

/** Only what the checks need: no queues, Valkey or HTTP. */
@Module({ imports: [RootConfigModule, DatabaseModule, CatalogueModule, MatchingModule] })
class MatchingExplainModule {}

async function person(prisma: PrismaService, email: string): Promise<ExplainPerson | null> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      status: true,
      emailVerifiedAt: true,
      onboarding: { select: { answers: true, finishedAt: true } },
    },
  });
  if (!user) return null;
  const answers = (user.onboarding?.answers ?? {}) as CandidateAnswers & {
    exam?: { requestedExams?: string[] };
  };
  return {
    id: user.id,
    name: fullName(user),
    email: user.email,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    onboardingFinished: user.onboarding?.finishedAt != null,
    answers,
    requestedExams: answers.exam?.requestedExams ?? [],
  };
}

async function facts(
  prisma: PrismaService,
  pool: MatchingPoolService,
  viewer: ExplainPerson,
  other: ExplainPerson,
  relatedExamIds: (examIds: readonly string[]) => string[],
): Promise<PairFacts> {
  const examIds = examIdsOf(viewer.answers);
  const [blocks, partnership, request, members] = await Promise.all([
    prisma.userBlock.findMany({
      where: {
        OR: [
          { blockerId: viewer.id, blockedId: other.id },
          { blockerId: other.id, blockedId: viewer.id },
        ],
      },
      select: { blockerId: true },
    }),
    pool.activePartnership(viewer.id, other.id),
    prisma.connectionRequest.findFirst({
      where: {
        OR: [
          { senderId: viewer.id, recipientId: other.id },
          { senderId: other.id, recipientId: viewer.id },
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: { senderId: true, status: true, expiresAt: true },
    }),
    examIds.length > 0
      ? pool.eligible(viewer.id, examIds, { relatedExamIds: relatedExamIds(examIds) })
      : Promise.resolve(null),
  ]);
  return {
    viewerBlockedOther: blocks.some((block) => block.blockerId === viewer.id),
    otherBlockedViewer: blocks.some((block) => block.blockerId === other.id),
    partnersSince: partnership?.createdAt ?? null,
    latestRequest: request
      ? {
          sentByViewer: request.senderId === viewer.id,
          status: request.status,
          expiresAt: request.expiresAt,
        }
      : null,
    inPool: members ? members.some((member) => member.user.id === other.id) : null,
  };
}

async function run(): Promise<void> {
  const [firstEmail, secondEmail] = parseEmails(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(MatchingExplainModule, {
    logger: ['error', 'warn'],
  });
  try {
    const prisma = app.get(PrismaService);
    const pool = app.get(MatchingPoolService);
    const [settings, catalogue, first, second] = await Promise.all([
      app.get(MatchingSettingsService).current(),
      app.get(CatalogueStore).snapshot(),
      person(prisma, firstEmail),
      person(prisma, secondEmail),
    ]);
    const scoring = scoreContext(catalogue, new Date());
    const lines: string[] = [];
    for (const [viewer, other, viewerEmail, otherEmail] of [
      [first, second, firstEmail, secondEmail],
      [second, first, secondEmail, firstEmail],
    ] as const) {
      const pair =
        viewer && other
          ? await facts(prisma, pool, viewer, other, (ids) => catalogue.relatedExamIds(ids))
          : null;
      const explanation = explainDirection({
        viewerEmail,
        otherEmail,
        viewer,
        other,
        facts: pair,
        settings,
        scoring,
      });
      lines.push(...formatExplanation(explanation, settings.weights), '');
    }
    lines.push(
      'Discover starts with no filters. A filter the viewer picks (schedule, timezone, language, country, search) can still hide someone. Profession and education level never hide anyone or change the score.',
    );
    process.stdout.write(`${lines.join('\n')}\n`);
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const logger = new Logger('matching-explain');
    logger.error(error instanceof Error ? error.message : String(error));
    logger.log(USAGE);
    process.exitCode = 1;
  });
}
