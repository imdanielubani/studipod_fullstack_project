import { Controller, Get, HttpStatus, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { CandidateExamsService } from './candidate-exams.service';
import { DirectoryQueryDto } from './dto/exams.dto';
import { DirectoryExamDetailDoc, DirectoryExamDoc, ExamFiltersDoc } from './dto/exams.responses';
import { EXAMS_DOC_ERRORS as E } from './exams.docs';
import type { DirectoryExamDetailView, DirectoryExamView, ExamFiltersView } from './exams.types';

/**
 * The Exam directory (design 13B): every exam StudiPod lists, with how many candidates
 * prepare for it, for browsing, adding to My exams and requesting a missing one
 * (`POST /catalogue/exams/requests`). Needs the candidate access token.
 */
@ApiTags('Exam directory')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'exams', version: '1' })
@UseGuards(CandidateAuthGuard)
export class ExamsController {
  constructor(private readonly exams: CandidateExamsService) {}

  @Get('filters')
  @ApiOperation({
    summary: 'Get the directory filters',
    description:
      'Categories, the countries with listed exams, the category of the candidate’s profession (where the Category filter starts) and their home country.',
  })
  @ApiDataResponse(HttpStatus.OK, ExamFiltersDoc, 'The filters.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  filters(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<ExamFiltersView> {
    return this.exams.filters(candidate.id);
  }

  @Get()
  @ApiOperation({
    summary: 'List the exams in the directory',
    description:
      'Listed exams in catalogue order, filtered by category, country and a search of the name, body and summary. Each says how many candidates prepare for it and whether it is in My exams.',
  })
  @ApiDataListResponse(HttpStatus.OK, DirectoryExamDoc, 'The exams (possibly none).')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  list(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Query() query: DirectoryQueryDto,
  ): Promise<DirectoryExamView[]> {
    return this.exams.directory(candidate.id, query);
  }

  @Get(':id')
  @ApiParam({ name: 'id', example: 'gb-final-frca' })
  @ApiOperation({
    summary: 'Get an exam’s directory page',
    description:
      'About, what it covers, usual months, candidates preparing and how many of them are near the candidate’s time zone, and the candidate’s own plan when it is in My exams.',
  })
  @ApiDataResponse(HttpStatus.OK, DirectoryExamDetailDoc, 'The exam.')
  @ApiErrorResponses(E.unauthenticated, E.notListed, E.rateLimited)
  get(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id') id: string,
  ): Promise<DirectoryExamDetailView> {
    return this.exams.directoryExam(candidate.id, id);
  }
}
