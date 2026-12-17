import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  CandidateExamAnswerDto,
  CandidateExamDaysAnswerDto,
  CandidateLocationAnswerDto,
  CandidateProfessionAnswerDto,
  CandidateStudyStyleAnswerDto,
  CandidateSubjectsAnswerDto,
  CandidateVisibilityAnswerDto,
} from './dto/onboarding.dto';
import { OnboardingFinishDoc, OnboardingProgressDoc } from './dto/onboarding.responses';
import { OnboardingPhotoService } from './onboarding-photo.service';
import { ONBOARDING_RULES, STEP_IDS } from './onboarding.constants';
import { ONBOARDING_DOC_ERRORS as E } from './onboarding.docs';
import { OnboardingService } from './onboarding.service';
import type { OnboardingProgressView, PartnerMatchView } from './onboarding.types';

const SAVED = 'Saved. The updated progress.';

/**
 * Candidate onboarding (design 11 · Onboarding & Profile Setup). Every route needs the
 * candidate access token. Each step is saved when the candidate presses Continue.
 * Requirements: studipod-webapp/docs/api-integration/candidate-onboarding-requirements.md
 */
@ApiTags('Candidate onboarding')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'onboarding', version: '1' })
@UseGuards(CandidateAuthGuard)
export class OnboardingController {
  constructor(
    private readonly onboarding: OnboardingService,
    private readonly photos: OnboardingPhotoService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get onboarding progress',
    description:
      'Saved answers, completed steps, the step to continue at, sidebar summaries and the completion percentage. Used for "Welcome back".',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, 'The progress (empty on first visit).')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  getProgress(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.getProgress(candidate.id);
  }

  @Put('steps/welcome')
  @ApiOperation({ summary: 'Step 1 · Welcome: start onboarding', description: 'No request body.' })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  saveWelcome(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveWelcome(candidate.id);
  }

  @Put('steps/location')
  @ApiOperation({
    summary: 'Step 2 · Where you are (required)',
    description:
      'Countries, home country, a region of the home country and one of its time zones (see /catalogue).',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.invalidAnswer, E.rateLimited)
  saveLocation(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateLocationAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'location', body);
  }

  @Put('steps/profession')
  @ApiOperation({
    summary: 'Step 3 · Profession',
    description:
      'Both IDs optional (null). Shown on cards and profiles as who the candidate is (unless they hide it); never used to find or score partners, which is by exam only.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.invalidAnswer, E.rateLimited)
  saveProfession(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateProfessionAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'profession', body);
  }

  @Put('steps/exam')
  @ApiOperation({
    summary: 'Step 4 · Your exam (required)',
    description: `One exam listed for the candidate’s countries (at most ${ONBOARDING_RULES.maxExams}; more are added in My exams, and exams already saved after the first are kept whatever their country: only the first is checked against the countries), or none with \`requestedExams\` when the exam is not listed.`,
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.invalidAnswer, E.rateLimited)
  saveExam(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateExamAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'exam', body);
  }

  @Put('steps/subjects')
  @ApiOperation({ summary: 'Step 6 · Subjects & weak areas', description: 'Free text lists.' })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.rateLimited)
  saveSubjects(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateSubjectsAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'subjects', body);
  }

  @Put('steps/study-style')
  @ApiOperation({
    summary: 'Step 7 · Study style',
    description: 'Languages, session length, partner level.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.invalidAnswer, E.rateLimited)
  saveStudyStyle(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateStudyStyleAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'study-style', body);
  }

  @Put('steps/exam-days')
  @ApiOperation({
    summary: 'Step 5 · Exam days',
    description:
      'Days with a part of the day and the candidate’s own hours inside it: morning 06:00–12:00, afternoon 12:00–18:00, evening 18:00–23:30, in half hours.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.invalidAnswer, E.rateLimited)
  saveExamDays(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateExamDaysAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'exam-days', body);
  }

  @Put('steps/visibility')
  @ApiOperation({
    summary: 'Step 8 · Visibility (also Settings › Privacy & visibility)',
    description:
      'Who can find the candidate, and what they see. Saved again from Settings › Privacy & visibility after onboarding, with two more choices: `showAvailability` and `useActivity` (left out: the saved choice stays, true when never saved). Takes effect in Find partners at once: `invite-only` hides the candidate from Discover, profiles and suggestions (people they already study with still see them); `showProfession`, `showEducationLevel` and `showExamDate` false leave those details off their card and profile. None of them changes who is matched or the match score: partners are found by exam only.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, SAVED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.incomplete, E.rateLimited)
  saveVisibility(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateVisibilityAnswerDto,
  ): Promise<OnboardingProgressView> {
    return this.onboarding.saveAnswer(candidate.id, 'visibility', body);
  }

  @Post('steps/:step/skip')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'step', enum: STEP_IDS })
  @ApiOperation({
    summary: 'Skip a step',
    description:
      'Marks the step done without an answer and removes any earlier answer. Where you are and Your exam cannot be skipped, and no later step can be skipped before they are answered. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, 'Skipped. The updated progress.')
  @ApiErrorResponses(E.unauthenticated, E.incomplete, E.notFound, E.invalidAnswer, E.rateLimited)
  skip(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('step') step: string,
  ): Promise<OnboardingProgressView> {
    if (!this.onboarding.isStep(step)) {
      throw new ApiException({
        status: HttpStatus.NOT_FOUND,
        code: COMMON_ERROR_CODES.notFound,
        message: 'Unknown onboarding step.',
      });
    }
    return this.onboarding.skip(candidate.id, step);
  }

  @Post('restart')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Start again',
    description:
      'Clears every answer. A candidate who had finished goes back to onboarding. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingProgressDoc, 'Cleared. Empty progress.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  restart(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<OnboardingProgressView> {
    return this.onboarding.restart(candidate.id);
  }

  @Post('finish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Finish onboarding and get suggested partners',
    description:
      'Needs Where you are and Your exam. The onboarding exam (the first) must still be listed for the candidate’s countries (`ONBOARDING_INVALID_ANSWER`, `exams.examId` `notInYourCountries`, after a change to Where you are); exams added later in My exams may be from any country and are never dropped. Sets the account’s `onboardingCompleted`, so log in opens Home from now on. Returns up to 3 suggested partners: finished, active, email verified candidates sharing an exam who are not invite-only, scored like Find partners (by exam; profession and education level never count). Ordered like Home’s Recommended partners (`GET /partners/discover?recommended=true`): people at or above the minimum score in Matching › Configuration first, best match first, then the best of the rest fill the list, so nobody sharing an exam is cut for a low score and the list is only empty when nobody shares an exam. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, OnboardingFinishDoc, 'Finished.')
  @ApiErrorResponses(E.unauthenticated, E.incomplete, E.invalidAnswer, E.rateLimited)
  finish(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<{ progress: OnboardingProgressView; matches: readonly PartnerMatchView[] }> {
    return this.onboarding.finish(candidate.id);
  }

  @Post('home-intro/seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Mark the Home welcome and tour as seen',
    description:
      'Call when the candidate skips or finishes the Home intro. Sets the account’s `homeIntroSeen`, so no device shows it again. Repeating it changes nothing. No request body.',
  })
  @ApiNoContentResponse({ description: 'Saved.' })
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  markHomeIntroSeen(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<void> {
    return this.onboarding.markHomeIntroSeen(candidate.id);
  }

  @Put('photo')
  @StrictRateLimit()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'JPG or PNG, up to 5 MB, at least 128 px.',
        },
      },
    },
  })
  @ApiOperation({
    summary: 'Add or replace the profile photo (optional last step)',
    description:
      'Also Settings › Profile photo (Upload and Change). The type is read from the file contents. The photo is turned upright, centre-cropped to 512 px WebP and stripped of metadata (camera, GPS). A replaced photo is deleted. Adds 10% to completion. `photoUrl` in the response is the new link (a new name each time, so it can be cached for good).',
  })
  @ApiDataResponse(
    HttpStatus.OK,
    OnboardingProgressDoc,
    'Saved. `hasPhoto` is true and `photoUrl` is set.',
  )
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.photoTooLarge,
    E.photoUnsupported,
    E.photoTooSmall,
    E.rateLimited,
    E.storageUnavailable,
  )
  async uploadPhoto(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Req() request: FastifyRequest,
  ): Promise<OnboardingProgressView> {
    await this.photos.upload(candidate.id, request);
    return this.onboarding.getProgress(candidate.id);
  }

  @Delete('photo')
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Remove the profile photo (Settings › Profile photo)',
    description:
      'The account goes back to initials in the app, Find partners and Messages, and the stored photo is deleted. Takes the photo’s 10% off completion. Removing when there is no photo changes nothing. No request body.',
  })
  @ApiDataResponse(
    HttpStatus.OK,
    OnboardingProgressDoc,
    'Removed. `hasPhoto` is false and `photoUrl` is null.',
  )
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async removePhoto(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
  ): Promise<OnboardingProgressView> {
    await this.photos.remove(candidate.id);
    return this.onboarding.getProgress(candidate.id);
  }
}
