import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
  type DocumentedError,
} from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import {
  AdminCatalogueListsService,
  type AdminExamView,
  type AdminGroupView,
  type AdminLanguageView,
  type AdminLevelView,
  type AdminProfessionView,
} from './admin-catalogue-lists.service';
import {
  AdminCatalogueRequestsService,
  type AdminRequestView,
} from './admin-catalogue-requests.service';
import {
  AdminCatalogueTaxonomyService,
  type AdminCountryView,
  type AdminRegionView,
} from './admin-catalogue-taxonomy.service';
import { ADMIN_CATALOGUE_DOC_ERRORS as E } from './admin-catalogue.docs';
import {
  AdminAddFromRequestDto,
  AdminCreateExamDto,
  AdminCreateLanguageDto,
  AdminCreateLevelDto,
  AdminCreateProfessionDto,
  AdminCreateRegionDto,
  AdminDeclineRequestDto,
  AdminGroupDto,
  AdminMatchRequestDto,
  AdminReorderLevelsDto,
  AdminRequestsQueryDto,
  AdminUpdateExamDto,
  AdminUpdateLanguageDto,
  AdminUpdateLevelDto,
  AdminUpdateProfessionDto,
  AdminUpdateRegionDto,
} from './dto/admin-catalogue.dto';
import {
  AdminCountryDoc,
  AdminExamDoc,
  AdminGroupDoc,
  AdminLanguageDoc,
  AdminLevelDoc,
  AdminProfessionDoc,
  AdminRegionDoc,
  AdminRequestCountsDoc,
  AdminRequestDoc,
} from './dto/admin-catalogue.responses';

type Admin = AuthenticatedAdministrator;
const view = (summary: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('exams.view'),
    ApiOperation({ summary }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('exams.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );

/**
 * The lists candidates pick from in onboarding (Sidebar › Examinations): exam catalogue,
 * professions and education levels, taxonomy (countries, regions, languages, profession
 * groups) and "Request it" requests. Reading needs exams.view; changes need exams.manage,
 * are audited and reach the webapp straight away.
 */
@ApiTags('Admin catalogue')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/catalogue', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminCatalogueController {
  constructor(
    private readonly lists: AdminCatalogueListsService,
    private readonly taxonomy: AdminCatalogueTaxonomyService,
    private readonly requests: AdminCatalogueRequestsService,
  ) {}

  // ---------------------------------------------------------------- exams
  @Get('exams')
  @view('List exams (all countries, live and hidden)')
  @ApiDataListResponse(HttpStatus.OK, AdminExamDoc, 'Every exam with how many candidates chose it.')
  listExams(): Promise<AdminExamView[]> {
    return this.lists.listExams();
  }

  @Post('exams')
  @change(
    'Add an exam',
    'Each exam belongs to one country. The id is made from the country and name and never changes.',
    E.validation,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminExamDoc, 'Added.')
  createExam(
    @Body() body: AdminCreateExamDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminExamView> {
    return this.lists.createExam(body, admin, requestContext(req));
  }

  @Patch('exams/:id')
  @change(
    'Edit an exam',
    'Rename it or move it to another country. Candidates who chose it see the change straight away.',
    E.validation,
    E.notFound,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.OK, AdminExamDoc, 'Saved.')
  updateExam(
    @Param('id') id: string,
    @Body() body: AdminUpdateExamDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminExamView> {
    return this.lists.updateExam(id, body, admin, requestContext(req));
  }

  @Post('exams/:id/hide')
  @HttpCode(HttpStatus.OK)
  @change(
    'Hide an exam from candidates',
    'New candidates can’t choose it; people who chose it keep it.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminExamDoc, 'Hidden.')
  hideExam(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminExamView> {
    return this.lists.setExamStatus(id, false, admin, requestContext(req));
  }

  @Post('exams/:id/show')
  @HttpCode(HttpStatus.OK)
  @change(
    'Show a hidden exam to candidates again',
    'It goes back into onboarding and the Exam directory.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminExamDoc, 'Live.')
  showExam(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminExamView> {
    return this.lists.setExamStatus(id, true, admin, requestContext(req));
  }

  @Delete('exams/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change(
    'Delete an exam',
    'Only when no candidate has chosen it and no resource in the Resource library is for it; otherwise hide it.',
    E.notFound,
    E.inUse,
  )
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteExam(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.lists.deleteExam(id, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- professions
  @Get('professions')
  @view('List professions')
  @ApiDataListResponse(HttpStatus.OK, AdminProfessionDoc, 'Every profession, in list order.')
  listProfessions(): Promise<AdminProfessionView[]> {
    return this.lists.listProfessions();
  }

  @Post('professions')
  @change(
    'Add a profession',
    'Popular ones show before candidates search.',
    E.validation,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminProfessionDoc, 'Added.')
  createProfession(
    @Body() body: AdminCreateProfessionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminProfessionView> {
    return this.lists.createProfession(body, admin, requestContext(req));
  }

  @Patch('professions/:id')
  @change(
    'Edit a profession',
    'Rename it, move it to another group, or add or remove it from the popular list.',
    E.validation,
    E.notFound,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.OK, AdminProfessionDoc, 'Saved.')
  updateProfession(
    @Param('id') id: string,
    @Body() body: AdminUpdateProfessionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminProfessionView> {
    return this.lists.updateProfession(id, body, admin, requestContext(req));
  }

  @Post('professions/:id/hide')
  @HttpCode(HttpStatus.OK)
  @change('Hide a profession from candidates', 'People who have it keep it.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminProfessionDoc, 'Hidden.')
  hideProfession(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminProfessionView> {
    return this.lists.setProfessionStatus(id, false, admin, requestContext(req));
  }

  @Post('professions/:id/show')
  @HttpCode(HttpStatus.OK)
  @change('Show a hidden profession again', 'Candidates can pick it again.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminProfessionDoc, 'Live.')
  showProfession(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminProfessionView> {
    return this.lists.setProfessionStatus(id, true, admin, requestContext(req));
  }

  @Delete('professions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change('Delete a profession', 'Only when no candidate has it.', E.notFound, E.inUse)
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteProfession(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.lists.deleteProfession(id, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- education levels
  @Get('education-levels')
  @view('List education levels')
  @ApiDataListResponse(HttpStatus.OK, AdminLevelDoc, 'In the order candidates see.')
  listLevels(): Promise<AdminLevelView[]> {
    return this.lists.listLevels();
  }

  @Post('education-levels')
  @change(
    'Add an education level',
    'New levels go to the end of the list.',
    E.validation,
    E.duplicate,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminLevelDoc, 'Added.')
  createLevel(
    @Body() body: AdminCreateLevelDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLevelView> {
    return this.lists.createLevel(body, admin, requestContext(req));
  }

  @Put('education-levels/order')
  @change(
    'Reorder education levels',
    'Send every level id once, in the new order.',
    E.validation,
    E.invalid,
  )
  @ApiDataListResponse(HttpStatus.OK, AdminLevelDoc, 'The levels in their new order.')
  reorderLevels(
    @Body() body: AdminReorderLevelsDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLevelView[]> {
    return this.lists.reorderLevels(body.ids, admin, requestContext(req));
  }

  @Patch('education-levels/:id')
  @change(
    'Edit an education level',
    'The short name shows in summaries.',
    E.validation,
    E.notFound,
    E.duplicate,
  )
  @ApiDataResponse(HttpStatus.OK, AdminLevelDoc, 'Saved.')
  updateLevel(
    @Param('id') id: string,
    @Body() body: AdminUpdateLevelDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLevelView> {
    return this.lists.updateLevel(id, body, admin, requestContext(req));
  }

  @Delete('education-levels/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change('Delete an education level', 'Only when no candidate has it.', E.notFound, E.inUse)
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteLevel(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.lists.deleteLevel(id, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- profession groups
  @Get('profession-groups')
  @view('List profession groups')
  @ApiDataListResponse(
    HttpStatus.OK,
    AdminGroupDoc,
    'Groups with their professions and candidates.',
  )
  listGroups(): Promise<AdminGroupView[]> {
    return this.lists.listGroups();
  }

  @Post('profession-groups')
  @change(
    'Add a profession group',
    'Groups sort the profession list in onboarding.',
    E.validation,
    E.duplicate,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminGroupDoc, 'Added.')
  createGroup(
    @Body() body: AdminGroupDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupView> {
    return this.lists.createGroup(body.name, admin, requestContext(req));
  }

  @Patch('profession-groups/:id')
  @change(
    'Rename a profession group',
    'Shows in onboarding straight away.',
    E.validation,
    E.notFound,
    E.duplicate,
  )
  @ApiDataResponse(HttpStatus.OK, AdminGroupDoc, 'Renamed.')
  renameGroup(
    @Param('id') id: string,
    @Body() body: AdminGroupDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminGroupView> {
    return this.lists.renameGroup(id, body.name, admin, requestContext(req));
  }

  @Delete('profession-groups/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change('Delete a profession group', 'Only when it has no professions.', E.notFound, E.inUse)
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteGroup(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.lists.deleteGroup(id, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- languages
  @Get('languages')
  @view('List languages')
  @ApiDataListResponse(
    HttpStatus.OK,
    AdminLanguageDoc,
    'Languages with how many candidates speak them.',
  )
  listLanguages(): Promise<AdminLanguageView[]> {
    return this.lists.listLanguages();
  }

  @Post('languages')
  @change(
    'Add a language',
    'Candidates pick languages in onboarding step 6.',
    E.validation,
    E.duplicate,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminLanguageDoc, 'Added.')
  createLanguage(
    @Body() body: AdminCreateLanguageDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLanguageView> {
    return this.lists.createLanguage(body, admin, requestContext(req));
  }

  @Patch('languages/:code')
  @change('Rename a language', 'The code never changes.', E.validation, E.notFound, E.duplicate)
  @ApiDataResponse(HttpStatus.OK, AdminLanguageDoc, 'Saved.')
  renameLanguage(
    @Param('code') code: string,
    @Body() body: AdminUpdateLanguageDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLanguageView> {
    return this.lists.renameLanguage(code, body.name, admin, requestContext(req));
  }

  @Post('languages/:code/hide')
  @HttpCode(HttpStatus.OK)
  @change('Hide a language from onboarding', 'Candidates who speak it keep it.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminLanguageDoc, 'Hidden.')
  hideLanguage(
    @Param('code') code: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLanguageView> {
    return this.lists.setLanguageStatus(code, false, admin, requestContext(req));
  }

  @Post('languages/:code/show')
  @HttpCode(HttpStatus.OK)
  @change('Show a hidden language again', 'Candidates can pick it again.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminLanguageDoc, 'Live.')
  showLanguage(
    @Param('code') code: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminLanguageView> {
    return this.lists.setLanguageStatus(code, true, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- countries and regions
  @Get('countries')
  @view('List the 195 countries')
  @ApiDataListResponse(
    HttpStatus.OK,
    AdminCountryDoc,
    'Countries with regions, time zones, exams and candidates; most candidates first.',
  )
  listCountries(): Promise<AdminCountryView[]> {
    return this.taxonomy.listCountries();
  }

  @Post('countries/:code/hide')
  @HttpCode(HttpStatus.OK)
  @change(
    'Hide a country from onboarding',
    'New candidates can’t choose it; people who chose it keep it. Countries can’t be added or deleted.',
    E.notFound,
  )
  @ApiDataResponse(HttpStatus.OK, AdminCountryDoc, 'Hidden.')
  hideCountry(
    @Param('code') code: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminCountryView> {
    return this.taxonomy.setCountryHidden(code.toUpperCase(), true, admin, requestContext(req));
  }

  @Post('countries/:code/show')
  @HttpCode(HttpStatus.OK)
  @change('Show a hidden country again', 'Candidates can choose it again.', E.notFound)
  @ApiDataResponse(HttpStatus.OK, AdminCountryDoc, 'Shown.')
  showCountry(
    @Param('code') code: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminCountryView> {
    return this.taxonomy.setCountryHidden(code.toUpperCase(), false, admin, requestContext(req));
  }

  @Get('countries/:code/regions')
  @view('List a country’s regions', E.notFound)
  @ApiDataListResponse(HttpStatus.OK, AdminRegionDoc, 'Empty: candidates pick the whole country.')
  listRegions(@Param('code') code: string): Promise<AdminRegionView[]> {
    return this.taxonomy.listRegions(code.toUpperCase());
  }

  @Post('countries/:code/regions')
  @change(
    'Add a region',
    'Candidates pick a region after their country; it sets their time zone. More than one time zone: they pick theirs.',
    E.validation,
    E.notFound,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.CREATED, AdminRegionDoc, 'Added.')
  createRegion(
    @Param('code') code: string,
    @Body() body: AdminCreateRegionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminRegionView> {
    return this.taxonomy.createRegion(code.toUpperCase(), body, admin, requestContext(req));
  }

  @Patch('regions/:id')
  @change(
    'Edit a region',
    'A new time zone moves session times and reminders for the candidates who live there.',
    E.validation,
    E.notFound,
    E.duplicate,
    E.invalid,
  )
  @ApiDataResponse(HttpStatus.OK, AdminRegionDoc, 'Saved.')
  updateRegion(
    @Param('id') id: string,
    @Body() body: AdminUpdateRegionDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminRegionView> {
    return this.taxonomy.updateRegion(id, body, admin, requestContext(req));
  }

  @Delete('regions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @change('Delete a region', 'Only when no candidate lives there.', E.notFound, E.inUse)
  @ApiNoContentResponse({ description: 'Deleted.' })
  async deleteRegion(
    @Param('id') id: string,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.taxonomy.deleteRegion(id, admin, requestContext(req));
  }

  // ---------------------------------------------------------------- requests
  @Get('requests')
  @view('List "Request it" requests', E.validation)
  @ApiDataListResponse(
    HttpStatus.OK,
    AdminRequestDoc,
    'Waiting: most asked first. Added and declined: newest first.',
  )
  listRequests(@Query() query: AdminRequestsQueryDto): Promise<AdminRequestView[]> {
    return this.requests.list(query.status ?? 'waiting');
  }

  @Get('requests/counts')
  @view('Count requests per tab')
  @ApiDataResponse(
    HttpStatus.OK,
    AdminRequestCountsDoc,
    'Counts for the tabs, header and sidebar badge.',
  )
  requestCounts(): ReturnType<AdminCatalogueRequestsService['counts']> {
    return this.requests.counts();
  }

  @Post('requests/:id/add')
  @HttpCode(HttpStatus.OK)
  @change(
    'Add a request to the catalogue',
    'Creates the exam (in a country) or profession (in a group), adds it to the onboarding answers of the candidates who asked, and can email them.',
    E.validation,
    E.notFound,
    E.duplicate,
    E.invalid,
    E.resolved,
  )
  @ApiDataResponse(HttpStatus.OK, AdminRequestDoc, 'Added.')
  addRequest(
    @Param('id') id: string,
    @Body() body: AdminAddFromRequestDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminRequestView> {
    return this.requests.add(id, body, admin, requestContext(req));
  }

  @Post('requests/:id/match')
  @HttpCode(HttpStatus.OK)
  @change(
    'Match a request to an existing item',
    'For another name of something already listed. The candidates who asked get it on their profile and can be emailed.',
    E.validation,
    E.notFound,
    E.invalid,
    E.resolved,
  )
  @ApiDataResponse(HttpStatus.OK, AdminRequestDoc, 'Matched.')
  matchRequest(
    @Param('id') id: string,
    @Body() body: AdminMatchRequestDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminRequestView> {
    return this.requests.match(id, body, admin, requestContext(req));
  }

  @Post('requests/:id/decline')
  @HttpCode(HttpStatus.OK)
  @change(
    'Decline a request',
    'Needs a reason, which candidates see in the email. Someone asking again puts it back in the queue.',
    E.validation,
    E.notFound,
    E.resolved,
  )
  @ApiDataResponse(HttpStatus.OK, AdminRequestDoc, 'Declined.')
  declineRequest(
    @Param('id') id: string,
    @Body() body: AdminDeclineRequestDto,
    @CurrentAdministrator() admin: Admin,
    @Req() req: FastifyRequest,
  ): Promise<AdminRequestView> {
    return this.requests.decline(id, body, admin, requestContext(req));
  }
}
