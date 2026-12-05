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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CandidateSubjectsAnswerDto } from '../onboarding/dto/onboarding.dto';
import { CandidateExamsService } from './candidate-exams.service';
import { AddMyExamDto } from './dto/exams.dto';
import { MyExamDoc } from './dto/exams.responses';
import { EXAMS_DOC_ERRORS as E } from './exams.docs';
import { MAX_MY_EXAMS } from './exams.constants';
import type { MyExamView } from './exams.types';

const UPDATED = 'Done. My exams as they are now, the main exam first.';

/**
 * My examinations (design 13): the exams the candidate prepares for. It is the onboarding
 * exam answer, so onboarding, matching and the admin counts see the same list. The first
 * exam is the main one; its subjects are onboarding step 5 and its days step 7.
 */
@ApiTags('My exams')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'me/exams', version: '1' })
@UseGuards(CandidateAuthGuard)
export class MyExamsController {
  constructor(private readonly exams: CandidateExamsService) {}

  @Get()
  @ApiOperation({ summary: 'List My exams', description: 'The main exam first.' })
  @ApiDataListResponse(HttpStatus.OK, MyExamDoc, 'My exams (empty before onboarding).')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  list(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<MyExamView[]> {
    return this.exams.list(candidate.id);
  }

  @Get(':examId')
  @ApiParam({ name: 'examId', example: 'gb-final-frca' })
  @ApiOperation({ summary: 'Get one of My exams' })
  @ApiDataResponse(HttpStatus.OK, MyExamDoc, 'The exam.')
  @ApiErrorResponses(E.unauthenticated, E.notMine, E.rateLimited)
  get(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('examId') examId: string,
  ): Promise<MyExamView> {
    return this.exams.get(candidate.id, examId);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add an exam from the directory',
    description: `Adds a listed exam after the others, without an exam month. Up to ${MAX_MY_EXAMS} exams, from any country. Adding one already there changes nothing.`,
  })
  @ApiDataListResponse(HttpStatus.OK, MyExamDoc, UPDATED)
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notListed, E.limit, E.rateLimited)
  add(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: AddMyExamDto,
  ): Promise<MyExamView[]> {
    return this.exams.add(candidate.id, body.examId);
  }

  @Delete(':examId')
  @ApiParam({ name: 'examId', example: 'gb-fficm-final' })
  @ApiOperation({
    summary: 'Remove an exam',
    description:
      'Deletes its subjects and weak areas; session history stays. The last exam can’t be removed. Removing the main exam makes the next one main (its subjects become the step 5 answer) and deletes the exam days, which were for the old main exam.',
  })
  @ApiDataListResponse(HttpStatus.OK, MyExamDoc, UPDATED)
  @ApiErrorResponses(E.unauthenticated, E.notMine, E.lastExam, E.rateLimited)
  remove(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('examId') examId: string,
  ): Promise<MyExamView[]> {
    return this.exams.remove(candidate.id, examId);
  }

  @Put(':examId/subjects')
  @ApiParam({ name: 'examId', example: 'gb-final-frca' })
  @ApiOperation({
    summary: 'Save an exam’s subjects and weak areas',
    description:
      'Replaces both lists (duplicates dropped, first spelling kept). For the main exam they are the onboarding step 5 answer.',
  })
  @ApiDataResponse(HttpStatus.OK, MyExamDoc, 'Saved. The exam.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notMine, E.rateLimited)
  saveSubjects(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('examId') examId: string,
    @Body() body: CandidateSubjectsAnswerDto,
  ): Promise<MyExamView> {
    return this.exams.saveSubjects(candidate.id, examId, body);
  }
}
