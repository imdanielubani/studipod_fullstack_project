import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CandidateOnboarding, Prisma } from '../../database/prisma/generated/client';
import { candidateUnauthenticated } from '../candidate-auth/candidate-auth.errors';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import {
  checkExam,
  checkExamDays,
  checkLocation,
  checkProfession,
  checkStudyStyle,
  checkSubjects,
  checkVisibility,
  type ProfessionAnswerInput,
} from './onboarding-answers';
import { OnboardingMatchingService } from './onboarding-matching.service';
import { completionOf, currentStepOf, summarise } from './onboarding-summaries';
import { REQUIRED_STEPS, STEP_IDS, requiredStepsBefore, type StepId } from './onboarding.constants';
import { invalidAnswer, onboardingIncomplete, requiredStepsFirst } from './onboarding.errors';
import type {
  AnswerStep,
  OnboardingAnswers,
  OnboardingProgressView,
  PartnerMatchView,
} from './onboarding.types';

/** A step answer as sent (the profession step may send `about: null` to clear it). */
type StepAnswer = NonNullable<OnboardingAnswers[AnswerStep]> | ProfessionAnswerInput;

const isStepId = (value: string): value is StepId =>
  (STEP_IDS as readonly string[]).includes(value);

/**
 * Candidate onboarding (design 11): each step is saved when the candidate presses Continue,
 * can be skipped (except the required ones), restarted, and finished. Finishing sets the
 * account's onboardingCompleted, so log in goes to Home from then on.
 */
/**
 * Steps after Where you are and Your exam can't be saved or skipped until both are answered
 * (the webapp sends the candidate back to the first one missing; this keeps any other
 * client to the same order).
 */
function requireEarlierSteps(record: CandidateOnboarding, step: StepId): void {
  const answers = answersOf(record);
  const missing = requiredStepsBefore(step, (required) => Boolean(answers[required as AnswerStep]));
  if (missing.length > 0) throw requiredStepsFirst(missing);
}

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly matching: OnboardingMatchingService,
    private readonly storage: ObjectStorage,
  ) {}

  async getProgress(userId: string): Promise<OnboardingProgressView> {
    return this.view(userId, await this.record(userId));
  }

  /** Welcome has no answer: saving it records that the candidate started. */
  async saveWelcome(userId: string): Promise<OnboardingProgressView> {
    await this.record(userId);
    return this.mutate(userId, (record) => ({
      completedSteps: addStep(record.completedSteps, 'welcome'),
      answeredSteps: addStep(record.answeredSteps, 'welcome'),
    }));
  }

  async saveAnswer(
    userId: string,
    step: AnswerStep,
    answer: StepAnswer,
  ): Promise<OnboardingProgressView> {
    await this.record(userId);
    const catalogue = await this.store.snapshot();
    return this.mutate(userId, (record) => {
      requireEarlierSteps(record, step);
      const answers = {
        ...answersOf(record),
        [step]: this.check(catalogue, step, answer, answersOf(record)),
      };
      return {
        answers: answers as Prisma.InputJsonValue,
        completedSteps: addStep(record.completedSteps, step),
        answeredSteps: addStep(record.answeredSteps, step),
      };
    });
  }

  /** Marks a step done without an answer (and removes any earlier answer). */
  async skip(userId: string, step: StepId): Promise<OnboardingProgressView> {
    if (REQUIRED_STEPS.includes(step)) throw invalidAnswer('step', 'required');
    await this.record(userId);
    return this.mutate(userId, (record) => {
      requireEarlierSteps(record, step);
      const remaining: { -readonly [K in AnswerStep]?: OnboardingAnswers[K] } = {
        ...answersOf(record),
      };
      delete remaining[step as AnswerStep];
      return {
        answers: remaining as Prisma.InputJsonValue,
        completedSteps: addStep(record.completedSteps, step),
        answeredSteps: record.answeredSteps.filter((item) => item !== step),
      };
    });
  }

  /**
   * The Home welcome and tour were skipped or finished, so no device shows them again.
   * Keeps the first time; repeating it changes nothing.
   */
  async markHomeIntroSeen(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, homeIntroSeenAt: null },
      data: { homeIntroSeenAt: new Date() },
    });
  }

  /** "Start again": clears every answer. A finished candidate goes back to onboarding. */
  async restart(userId: string): Promise<OnboardingProgressView> {
    await this.record(userId);
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      await tx.user.update({ where: { id: userId }, data: { onboardingCompletedAt: null } });
      return tx.candidateOnboarding.update({
        where: { userId },
        data: { answers: {}, completedSteps: [], answeredSteps: [], finishedAt: null },
      });
    });
    return this.view(userId, updated);
  }

  /**
   * Needs Where you are and Your exam, with the onboarding exam (the first) listed for the
   * chosen countries; exams added later in My exams are not checked against them. Checked
   * and written under the row lock, so a Start again at the same moment cannot leave a
   * finished account without answers. Returns suggested partners (possibly none).
   */
  async finish(
    userId: string,
  ): Promise<{ progress: OnboardingProgressView; matches: readonly PartnerMatchView[] }> {
    await this.record(userId);
    const catalogue = await this.store.snapshot();
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const record = await tx.candidateOnboarding.findUniqueOrThrow({ where: { userId } });
      const answers = answersOf(record);
      const missing = REQUIRED_STEPS.filter((step) => !answers[step as AnswerStep]);
      if (missing.length > 0) throw onboardingIncomplete(missing);
      // Countries may have changed after the exam was chosen. Only the onboarding exam (the
      // first) is checked against them: exams added later in My exams may be from anywhere.
      if (answers.exam) checkExam(answers.exam, catalogue, answers);
      await tx.user.updateMany({
        where: { id: userId, onboardingCompletedAt: null },
        data: { onboardingCompletedAt: now },
      });
      return tx.candidateOnboarding.update({
        where: { userId },
        data: { finishedAt: record.finishedAt ?? now },
      });
    });
    return {
      progress: await this.view(userId, updated),
      matches: await this.matching.suggest(userId, answersOf(updated)),
    };
  }

  isStep(value: string): value is StepId {
    return isStepId(value);
  }

  private check(
    catalogue: CatalogueSnapshot,
    step: AnswerStep,
    answer: StepAnswer,
    saved: OnboardingAnswers,
  ): StepAnswer {
    switch (step) {
      case 'location':
        return checkLocation(answer as OnboardingAnswers['location'] & object, catalogue, saved);
      case 'profession':
        return checkProfession(answer as ProfessionAnswerInput, catalogue, saved);
      case 'exam':
        return checkExam(answer as OnboardingAnswers['exam'] & object, catalogue, saved);
      case 'subjects':
        return checkSubjects(answer as OnboardingAnswers['subjects'] & object);
      case 'study-style':
        return checkStudyStyle(
          answer as OnboardingAnswers['study-style'] & object,
          catalogue,
          saved,
        );
      case 'exam-days':
        return checkExamDays(answer as OnboardingAnswers['exam-days'] & object);
      case 'visibility':
        return checkVisibility(
          answer as OnboardingAnswers['visibility'] & object,
          saved.visibility,
        );
    }
  }

  /**
   * Read-modify-write under a row lock, so two steps saved at the same moment never
   * overwrite each other's answers.
   */
  private async mutate(
    userId: string,
    change: (record: CandidateOnboarding) => Prisma.CandidateOnboardingUpdateInput,
  ): Promise<OnboardingProgressView> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const record = await tx.candidateOnboarding.findUniqueOrThrow({ where: { userId } });
      return tx.candidateOnboarding.update({ where: { userId }, data: change(record) });
    });
    return this.view(userId, updated);
  }

  private async lock(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM candidate_onboarding WHERE user_id = ${userId}::uuid FOR UPDATE`;
  }

  /** The candidate's onboarding row, created on first use. */
  private async record(userId: string): Promise<CandidateOnboarding> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw candidateUnauthenticated();
    // INSERT … ON CONFLICT DO NOTHING: parallel first saves never collide.
    await this.prisma.candidateOnboarding.createMany({
      data: [{ userId, completedSteps: [], answeredSteps: [] }],
      skipDuplicates: true,
    });
    return this.prisma.candidateOnboarding.findUniqueOrThrow({ where: { userId } });
  }

  private async view(userId: string, record: CandidateOnboarding): Promise<OnboardingProgressView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { photoKey: true },
    });
    const hasPhoto = Boolean(user?.photoKey);
    const completedSteps = STEP_IDS.filter((step) => record.completedSteps.includes(step));
    const answeredSteps = STEP_IDS.filter((step) => record.answeredSteps.includes(step));
    const answers = answersOf(record);
    return {
      currentStep: currentStepOf(completedSteps),
      completedSteps,
      summaries: summarise(answers, await this.store.snapshot()),
      completion: completionOf(answeredSteps, hasPhoto),
      answers,
      isFinished: record.finishedAt !== null,
      hasPhoto,
      photoUrl: this.storage.publicUrlOrNull(user?.photoKey ?? null),
    };
  }
}

function answersOf(record: CandidateOnboarding): OnboardingAnswers {
  const value = record.answers;
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function addStep(steps: readonly string[], step: StepId): string[] {
  return steps.includes(step) ? [...steps] : [...steps, step];
}
