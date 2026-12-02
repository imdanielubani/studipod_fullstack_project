import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../../candidate-auth/candidate-session.service';
import { CandidateExamRequestDto, CandidateProfessionRequestDto } from '../dto/onboarding.dto';
import {
  CatalogueItemDoc,
  CountryDoc,
  ExamDoc,
  LanguageDoc,
  RegionCatalogueDoc,
} from '../dto/onboarding.responses';
import { ONBOARDING_DOC_ERRORS as E } from '../onboarding.docs';
import { invalidAnswer } from '../onboarding.errors';
import { CatalogueRequestsService } from '../../../modules/catalogue/catalogue-requests.service';
import { CatalogueStore } from '../../../modules/catalogue/catalogue-store.service';
import { CatalogueRequestType } from '../../../database/prisma/generated/client';
import type {
  CatalogueItem,
  Country,
  Exam,
  Language,
  RegionCatalogue,
} from '../../../modules/catalogue/catalogue.types';

const MAX_QUERY_LENGTH = 80;
const MAX_COUNTRIES = 10;

/**
 * Onboarding reference lists (countries, regions, professions, education levels, exams,
 * languages) and "Request it" for missing professions and exams. The lists are public and
 * the same for everyone; requests need the candidate access token.
 */
@ApiTags('Catalogue')
@Controller({ path: 'catalogue', version: '1' })
export class CatalogueController {
  constructor(
    private readonly store: CatalogueStore,
    private readonly requests: CatalogueRequestsService,
  ) {}

  @Get('countries')
  @ApiOperation({ summary: 'List countries', description: 'The 195 countries, by English name.' })
  @ApiDataListResponse(HttpStatus.OK, CountryDoc, 'Countries.')
  @ApiErrorResponses(E.rateLimited)
  async listCountries(): Promise<readonly Country[]> {
    return (await this.store.snapshot()).listCountries();
  }

  @Get('countries/:code/regions')
  @ApiOperation({
    summary: 'List the regions (or states) of a country',
    description:
      'Detailed regions where StudiPod has them; otherwise the whole country as one region (`all`), with a choice of time zones where the country has several.',
  })
  @ApiDataResponse(HttpStatus.OK, RegionCatalogueDoc, 'Regions with their time zones.')
  @ApiErrorResponses(E.notFound, E.rateLimited)
  async listRegions(@Param('code') code: string): Promise<RegionCatalogue> {
    const regions = (await this.store.snapshot()).regionsOf(code.toUpperCase());
    if (!regions) {
      throw new ApiException({
        status: HttpStatus.NOT_FOUND,
        code: COMMON_ERROR_CODES.notFound,
        message: 'Unknown country.',
      });
    }
    return regions;
  }

  @Get('professions')
  @ApiQuery({ name: 'query', required: false, description: 'Empty: the popular list.' })
  @ApiOperation({ summary: 'Search professions' })
  @ApiDataListResponse(HttpStatus.OK, CatalogueItemDoc, 'Professions; `meta` is the group.')
  @ApiErrorResponses(E.rateLimited)
  async searchProfessions(@Query('query') query?: string): Promise<readonly CatalogueItem[]> {
    return (await this.store.snapshot()).searchProfessions(
      (query ?? '').slice(0, MAX_QUERY_LENGTH),
    );
  }

  @Get('education-levels')
  @ApiOperation({ summary: 'List education levels' })
  @ApiDataListResponse(HttpStatus.OK, CatalogueItemDoc, 'Levels; `meta` is a hint.')
  @ApiErrorResponses(E.rateLimited)
  async listEducationLevels(): Promise<readonly CatalogueItem[]> {
    return (await this.store.snapshot()).listEducationLevels();
  }

  @Get('exams')
  @ApiQuery({
    name: 'countries',
    required: true,
    example: 'GB,US',
    description: 'Comma-separated country codes (up to 10).',
  })
  @ApiOperation({ summary: 'List exams for the candidate’s countries' })
  @ApiDataListResponse(HttpStatus.OK, ExamDoc, 'Exams.')
  @ApiErrorResponses(E.rateLimited)
  async listExams(@Query('countries') countries?: string): Promise<readonly Exam[]> {
    const codes = (countries ?? '')
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, MAX_COUNTRIES);
    return (await this.store.snapshot()).listExams(codes);
  }

  @Get('languages')
  @ApiOperation({ summary: 'List languages' })
  @ApiDataListResponse(HttpStatus.OK, LanguageDoc, 'Languages.')
  @ApiErrorResponses(E.rateLimited)
  async listLanguages(): Promise<readonly Language[]> {
    return (await this.store.snapshot()).listLanguages();
  }

  @Post('professions/requests')
  @HttpCode(HttpStatus.ACCEPTED)
  @StrictRateLimit()
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'Request a profession that is not listed',
    description:
      'Reviewed by StudiPod. The same name from several candidates is one request. If it was already added, the candidate gets it straight away.',
  })
  @ApiAcceptedResponse({ description: 'Request received.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.requestLimit, E.rateLimited)
  async requestProfession(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateProfessionRequestDto,
  ): Promise<void> {
    await this.requests.ask(candidate.id, {
      type: CatalogueRequestType.PROFESSION,
      name: body.name,
    });
  }

  @Post('exams/requests')
  @HttpCode(HttpStatus.ACCEPTED)
  @StrictRateLimit()
  @UseGuards(CandidateAuthGuard)
  @ApiBearerAuth('candidateAccessToken')
  @ApiOperation({
    summary: 'Request an exam that is not listed',
    description:
      'Reviewed by StudiPod. The same exam and country from several candidates is one request. If it was already added, the candidate gets it straight away.',
  })
  @ApiAcceptedResponse({ description: 'Request received.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.invalidAnswer, E.requestLimit, E.rateLimited)
  async requestExam(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Body() body: CandidateExamRequestDto,
  ): Promise<void> {
    if (!(await this.store.snapshot()).isCountry(body.country)) {
      throw invalidAnswer('country', 'unknownCountry');
    }
    await this.requests.ask(candidate.id, {
      type: CatalogueRequestType.EXAM,
      name: body.name,
      countryCode: body.country,
      details: body.details ?? '',
    });
  }
}
