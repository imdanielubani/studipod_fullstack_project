import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import type { CatalogueSnapshot, SnapshotExam } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { CatalogueUsageService } from '../../modules/catalogue/catalogue-usage.service';
import { countryName } from '../../modules/catalogue/countries';
import { candidateUnauthenticated } from '../candidate-auth/candidate-auth.errors';
import type { ExamChoice, OnboardingAnswers, SubjectsAnswer } from '../onboarding/onboarding.types';
import { isNearby } from './exam-time';
import { EXAMS_RULES } from './exams.constants';
import { examNotFound } from './exams.errors';
import type {
  DirectoryExamDetailView,
  DirectoryExamView,
  ExamFiltersView,
  MyExamView,
} from './exams.types';
import {
  addExam,
  myExamChoices,
  removeExam,
  saveExamSubjects,
  subjectsOf,
  type MyExamsState,
} from './my-exams-answers';

export interface DirectoryQuery {
  readonly q?: string;
  /** A category id; left out: every category. */
  readonly category?: string;
  /** A country code; left out: every country. */
  readonly country?: string;
}

type Row = { key: string | null; n: bigint | number };

function answersOf(value: Prisma.JsonValue | undefined): OnboardingAnswers {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** Lower case without accents, so "Prométric" matches "prometric". */
function normalise(text: string): string {
  return text
    .toLocaleLowerCase('en-GB')
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');
}

/**
 * The Exam directory (every listed exam, with how many candidates prepare for it) and My
 * exams (the exams a candidate prepares for). My exams reads and writes the candidate's
 * onboarding exam answer, so matching, the admin counts and onboarding all see one list.
 */
@Injectable()
export class CandidateExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly usage: CatalogueUsageService,
  ) {}

  // ---------------------------------------------------------------- directory
  async filters(userId: string): Promise<ExamFiltersView> {
    const [catalogue, answers] = await Promise.all([this.store.snapshot(), this.answers(userId)]);
    const codes = [...new Set(catalogue.listDirectoryExams().map((exam) => exam.countryCode))];
    const category = catalogue.categoryOfProfession(answers.profession?.professionId);
    return {
      categories: catalogue.listCategories(),
      countries: codes
        .map((code) => ({ code, name: countryName(code) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en-GB')),
      defaultCategory: category && catalogue.hasProfessionCategory(category) ? category : null,
      homeCountry: answers.location?.homeCountry ?? null,
    };
  }

  /** Listed exams in the category and country whose name, body or summary has the search. */
  async directory(userId: string, query: DirectoryQuery): Promise<DirectoryExamView[]> {
    const [catalogue, answers, usage] = await Promise.all([
      this.store.snapshot(),
      this.answers(userId),
      this.usage.usage(),
    ]);
    const mine = new Set(myExamChoices(answers).map((choice) => choice.examId));
    const needle = normalise((query.q ?? '').trim().slice(0, EXAMS_RULES.maxQueryLength));
    return catalogue
      .listDirectoryExams()
      .filter(
        (exam) =>
          (!query.category || exam.groupId === query.category) &&
          (!query.country || exam.countryCode === query.country) &&
          (needle === '' ||
            [exam.name, exam.organisation, exam.summary].some((text) =>
              normalise(text).includes(needle),
            )),
      )
      .map((exam) =>
        this.directoryView(exam, catalogue, usage.exams.get(exam.id) ?? 0, mine.has(exam.id)),
      );
  }

  /** A listed exam's page; an exam StudiPod has since hidden only for those who have it. */
  async directoryExam(userId: string, examId: string): Promise<DirectoryExamDetailView> {
    const [catalogue, answers] = await Promise.all([this.store.snapshot(), this.answers(userId)]);
    const exam = catalogue.examDetails(examId);
    const choices = myExamChoices(answers);
    const index = choices.findIndex((choice) => choice.examId === examId);
    const isListed = exam !== null && exam.live && catalogue.isCountry(exam.countryCode);
    if (!exam || (!isListed && index === -1)) throw examNotFound();
    // Counted now, not from the shared cache: the page is opened right after adding it.
    const { preparing, inTimezone } = await this.counts(examId, answers.location?.timezone);
    const choice = choices[index];
    return {
      ...this.directoryView(exam, catalogue, preparing, index !== -1),
      about: exam.about,
      covers: [...exam.covers],
      usualMonths: [...exam.usualMonths],
      inTimezone,
      myExam: choice ? this.myExamView(choice, index, answers, catalogue) : null,
    };
  }

  // ---------------------------------------------------------------- my exams
  async list(userId: string): Promise<MyExamView[]> {
    const [catalogue, answers] = await Promise.all([this.store.snapshot(), this.answers(userId)]);
    return this.myExams(answers, catalogue);
  }

  async get(userId: string, examId: string): Promise<MyExamView> {
    const exam = (await this.list(userId)).find((item) => item.id === examId);
    if (!exam) throw examNotFound('This exam isn’t in your exams.');
    return exam;
  }

  /** Adds a listed exam (from the Exam directory). */
  async add(userId: string, examId: string): Promise<MyExamView[]> {
    const catalogue = await this.store.snapshot();
    const exam = catalogue.examDetails(examId);
    if (!exam || !exam.live || !catalogue.isCountry(exam.countryCode)) throw examNotFound();
    return this.change(userId, (state) => addExam(state, examId));
  }

  async remove(userId: string, examId: string): Promise<MyExamView[]> {
    return this.change(userId, (state) => removeExam(state, examId));
  }

  async saveSubjects(userId: string, examId: string, input: SubjectsAnswer): Promise<MyExamView> {
    const exams = await this.change(userId, (state) => saveExamSubjects(state, examId, input));
    const exam = exams.find((item) => item.id === examId);
    if (!exam) throw examNotFound('This exam isn’t in your exams.');
    return exam;
  }

  /**
   * The category an exam request is filed under: the one the candidate chose when it is a
   * real category, otherwise their profession's.
   */
  async requestCategory(userId: string, asked: string | undefined): Promise<string | null> {
    const catalogue = await this.store.snapshot();
    if (asked && catalogue.hasProfessionCategory(asked)) return asked;
    const answers = await this.answers(userId);
    const category = catalogue.categoryOfProfession(answers.profession?.professionId);
    return category && catalogue.hasProfessionCategory(category) ? category : null;
  }

  // ---------------------------------------------------------------- internals
  private async answers(userId: string): Promise<OnboardingAnswers> {
    const row = await this.prisma.candidateOnboarding.findUnique({
      where: { userId },
      select: { answers: true },
    });
    return answersOf(row?.answers);
  }

  /** Read-modify-write under the onboarding row lock, as every onboarding save does. */
  private async change(
    userId: string,
    next: (state: MyExamsState) => MyExamsState,
  ): Promise<MyExamView[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw candidateUnauthenticated();
    await this.prisma.candidateOnboarding.createMany({
      data: [{ userId, completedSteps: [], answeredSteps: [] }],
      skipDuplicates: true,
    });
    const answers = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM candidate_onboarding WHERE user_id = ${userId}::uuid FOR UPDATE`;
      const record = await tx.candidateOnboarding.findUniqueOrThrow({ where: { userId } });
      const current: MyExamsState = {
        answers: answersOf(record.answers),
        completedSteps: record.completedSteps,
        answeredSteps: record.answeredSteps,
      };
      const updated = next(current);
      if (updated === current) return current.answers;
      await tx.candidateOnboarding.update({
        where: { userId },
        data: {
          answers: updated.answers as Prisma.InputJsonValue,
          completedSteps: [...updated.completedSteps],
          answeredSteps: [...updated.answeredSteps],
        },
      });
      return updated.answers;
    });
    // The directory's counts include this candidate's change straight away.
    this.usage.invalidate();
    return this.myExams(answers, await this.store.snapshot());
  }

  private myExams(answers: OnboardingAnswers, catalogue: CatalogueSnapshot): MyExamView[] {
    return myExamChoices(answers).flatMap((choice, index) => {
      const view = this.myExamView(choice, index, answers, catalogue);
      return view ? [view] : [];
    });
  }

  private myExamView(
    choice: ExamChoice,
    index: number,
    answers: OnboardingAnswers,
    catalogue: CatalogueSnapshot,
  ): MyExamView | null {
    const exam = catalogue.examDetails(choice.examId);
    // An exam can't be deleted while candidates have it; skip one that is gone all the same.
    if (!exam) return null;
    const isPrimary = index === 0;
    const { subjects, weakAreas } = subjectsOf(answers, choice, isPrimary);
    const examDays = isPrimary
      ? [...new Set((answers['exam-days']?.days ?? []).map((day) => day.date))].sort()
      : [];
    return {
      id: exam.id,
      name: exam.name,
      countryCode: exam.countryCode,
      countryName: countryName(exam.countryCode),
      categoryId: exam.groupId,
      categoryName: catalogue.categoryName(exam.groupId),
      organisation: exam.organisation,
      isPrimary,
      isListed: exam.live && catalogue.isCountry(exam.countryCode),
      examMonth: choice.month ?? null,
      examDays,
      subjects: [...subjects],
      weakAreas: [...weakAreas],
    };
  }

  private directoryView(
    exam: SnapshotExam,
    catalogue: CatalogueSnapshot,
    preparing: number,
    isInMyExams: boolean,
  ): DirectoryExamView {
    return {
      id: exam.id,
      name: exam.name,
      countryCode: exam.countryCode,
      countryName: countryName(exam.countryCode),
      categoryId: exam.groupId,
      categoryName: catalogue.categoryName(exam.groupId),
      organisation: exam.organisation,
      summary: exam.summary,
      preparing,
      isInMyExams,
    };
  }

  /**
   * Candidates preparing for the exam (as the directory and admin counts: every saved
   * answer), and how many of them have a UTC offset close to the given zone's right now.
   */
  private async counts(
    examId: string,
    timezone: string | undefined,
  ): Promise<{ preparing: number; inTimezone: number | null }> {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT o.answers -> 'location' ->> 'timezone' AS key, count(*) AS n
      FROM candidate_onboarding o,
        jsonb_array_elements(COALESCE(o.answers -> 'exam' -> 'exams', '[]'::jsonb)) e
      WHERE e ->> 'examId' = ${examId}
      GROUP BY 1`;
    const now = new Date();
    let preparing = 0;
    let inTimezone = 0;
    for (const row of rows) {
      const n = Number(row.n);
      preparing += n;
      if (timezone && row.key && isNearby(row.key, timezone, now, EXAMS_RULES.nearbyOffsetMinutes))
        inTimezone += n;
    }
    return { preparing, inTimezone: timezone ? inTimezone : null };
  }
}
