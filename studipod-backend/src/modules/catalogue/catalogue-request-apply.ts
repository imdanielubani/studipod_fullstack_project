import type { PrismaService } from '../../database/prisma.service';
import { CatalogueRequestType, type Prisma } from '../../database/prisma/generated/client';

/**
 * Most exams in My exams once onboarding is finished (raised from 5 in December 2026); more
 * are added there one by one, from any country.
 */
export const MAX_MY_EXAMS = 1000;
/** Onboarding picks one exam (`ONBOARDING_RULES.maxExams`); more are added in My exams. */
const MAX_ONBOARDING_EXAMS = 1;

type Answers = Record<string, unknown> & {
  exam?: { exams?: { examId: string; month: string | null }[]; requestedExams?: string[] };
  profession?: { professionId: string | null; educationLevelId: string | null };
  location?: { countries?: string[] };
};

export interface RequestResult {
  readonly type: CatalogueRequestType;
  /** What the candidate typed. */
  readonly askedName: string;
  /** The exam or profession the request was added as or matched to. */
  readonly itemId: string;
  /** Exams only: the exam's country. */
  readonly examCountry: string | null;
}

/**
 * Gives a resolved request's item to one candidate, under the same row lock onboarding uses:
 * an exam replacing the typed request (during onboarding: when they have none yet, in one
 * of their countries; once it is finished: up to MAX_MY_EXAMS, any country, as the Exam directory
 * allows), or a profession when they have none. Returns true when their answers changed to
 * include the item.
 */
export async function applyRequestResult(
  prisma: PrismaService,
  result: RequestResult,
  userId: string,
): Promise<boolean> {
  const asked = result.askedName.toLocaleLowerCase('en-GB');
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { answers: Answers; answered_steps: string[]; finished_at: Date | null }[]
    >`
      SELECT answers, answered_steps, finished_at FROM candidate_onboarding WHERE user_id = ${userId}::uuid FOR UPDATE`;
    const row = rows[0];
    if (!row) return false;
    const answers: Answers = { ...row.answers };
    const answered = [...row.answered_steps];
    let given = false;
    if (result.type === CatalogueRequestType.PROFESSION) {
      if (answers.profession?.professionId) return false;
      answers.profession = {
        professionId: result.itemId,
        educationLevelId: answers.profession?.educationLevelId ?? null,
      };
      if (!answered.includes('profession')) answered.push('profession');
      given = true;
    } else {
      const current = answers.exam ?? { exams: [] };
      const exams = [...(current.exams ?? [])];
      const before = current.requestedExams ?? [];
      const requested = before.filter((n) => n.toLocaleLowerCase('en-GB') !== asked);
      const countries = answers.location?.countries;
      // Onboarding lists exams of the candidate's countries only; My exams takes any country.
      const fits =
        row.finished_at !== null ||
        !countries ||
        (result.examCountry !== null && countries.includes(result.examCountry));
      const already = exams.some((e) => e.examId === result.itemId);
      const limit = row.finished_at ? MAX_MY_EXAMS : MAX_ONBOARDING_EXAMS;
      if (fits && !already && exams.length < limit) {
        exams.push({ examId: result.itemId, month: null });
        given = true;
      }
      if (!given && requested.length === before.length) return already;
      answers.exam = { exams, ...(requested.length ? { requestedExams: requested } : {}) };
      given = given || already;
    }
    await tx.candidateOnboarding.update({
      where: { userId },
      data: { answers: answers as Prisma.InputJsonValue, answeredSteps: answered },
    });
    return given;
  });
}
