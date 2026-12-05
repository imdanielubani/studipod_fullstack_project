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
  ProfessionCategoryDoc,
  ProfessionDoc,
  RegionCatalogueDoc,
} from '../dto/onboarding.responses';
import { ONBOARDING_DOC_ERRORS as E } from '../onboarding.docs';
import { invalidAnswer } from '../onboarding.errors';
import { CandidateExamsService } from '../../exams/candidate-exams.service';
import { CatalogueRequestsService } from '../../../modules/catalogue/catalogue-requests.service';
import { CatalogueStore } from '../../../modules/catalogue/catalogue-store.service';
import { CatalogueRequestType } from '../../../database/prisma/generated/client';
import type {
  CatalogueItem,
  Country,
  Exam,
  Language,
  Profession,
  ProfessionCategory,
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
    private readonly exams: CandidateExamsService,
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

  @Get('profession-categories')
  @ApiOperation({
    summary: 'List profession categories',
    description:
      'Chosen before the profession on step 3 (Medical, Tech, …), in order. Categories without a profession to choose are left out.',
  })
  @ApiDataListResponse(HttpStatus.OK, ProfessionCategoryDoc, 'Categories.')
  @ApiErrorResponses(E.rateLimited)
  async listProfessionCategories(): Promise<readonly ProfessionCategory[]> {
    return (await this.store.snapshot()).listProfessionCategories();
  }

  @Get('professions')
  @ApiQuery({
    name: 'query',
    required: false,
    description: 'Empty: the popular list, or every profession in the category.',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    description: 'A category id from `profession-categories`: only professions in it.',
  })
  @ApiOperation({ summary: 'Search professions' })
  @ApiDataListResponse(HttpStatus.OK, CatalogueItemDoc, 'Professions; `meta` is the category.')
  @ApiErrorResponses(E.notFound, E.rateLimited)
  async searchProfessions(
    @Query('query') query?: string,
    @Query('category') category?: string,
  ): Promise<readonly CatalogueItem[]> {
    const catalogue = await this.store.snapshot();
    if (category !== undefined && !catalogue.hasProfessionCategory(category)) {
      throw new ApiException({
        status: HttpStatus.NOT_FOUND,
        code: COMMON_ERROR_CODES.notFound,
        message: 'Unknown profession category.',
      });
    }
    return catalogue.searchProfessions((query ?? '').slice(0, MAX_QUERY_LENGTH), category);
  }

  @Get('professions/:id')
  @ApiOperation({
    summary: 'Get one profession with its category',
    description:
      'Restores a saved answer: the profession’s name and the category to show it under.',
  })
  @ApiDataResponse(HttpStatus.OK, ProfessionDoc, 'The profession.')
  @ApiErrorResponses(E.notFound, E.rateLimited)
  async getProfession(@Param('id') id: string): Promise<Profession> {
    const profession = (await this.store.snapshot()).professionWithCategory(id);
    if (!profession) {
      throw new ApiException({
        status: HttpStatus.NOT_FOUND,
        code: COMMON_ERROR_CODES.notFound,
        message: 'Unknown profession.',
      });
    }
    return profession;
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
      'Reviewed by StudiPod. The same exam and country from several candidates is one request, filed under the first category given (`category`, or the candidate’s profession’s). If it was already added, the candidate gets it straight away: during onboarding when it is in one of their countries and they have fewer than 2 exams, afterwards when they have fewer than 5.',
  })
  @ApiAcceptedResponse({ description: 'Request received.' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.invalidAnswer,
    E.requestLimit,
    E.rateLimited,
  )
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
      groupId: await this.exams.requestCategory(candidate.id, body.category),
    });
  }
}
