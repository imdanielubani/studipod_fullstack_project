import {
  applyDecorators,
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
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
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
import type { RenderedEmail } from '../../email/content/render-template';
import type { EmailImageKind } from '../../file-storage/email-image';
import {
  AdminEmailBrandingService,
  parseAudience,
  type EmailBrandingView,
} from './admin-email-branding.service';
import {
  AdminEmailTemplatesService,
  type EmailTemplateDetailView,
  type EmailTemplateSummaryView,
} from './admin-email-templates.service';
import { ADMIN_EMAILS_DOC_ERRORS as E } from './admin-emails.docs';
import {
  PreviewEmailDto,
  SaveEmailBrandingDto,
  SaveEmailTemplateDto,
  SendTestEmailDto,
} from './dto/admin-emails.dto';
import {
  EmailBrandingDoc,
  EmailTemplateDetailDoc,
  EmailTemplateSummaryDoc,
  RenderedEmailDoc,
  TestEmailSentDoc,
} from './dto/admin-emails.responses';

type Admin = AuthenticatedAdministrator;
const view = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('emails.view'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const change = (summary: string, description: string, ...errors: DocumentedError[]) =>
  applyDecorators(
    RequirePermissions('emails.view', 'emails.manage'),
    ApiOperation({ summary, description }),
    ApiErrorResponses(E.unauthenticated, E.forbidden, E.rateLimited, ...errors),
  );
const IMAGE_BODY = ApiBody({
  schema: {
    type: 'object',
    required: ['image'],
    properties: { image: { type: 'string', format: 'binary', description: 'The image file.' } },
  },
});

/**
 * Sidebar › Settings › Email templates: the wording of every email StudiPod
 * sends, and how candidate (webapp) and staff (admin) emails look. Reading
 * needs emails.view; changes and test emails need emails.manage.
 */
@ApiTags('Admin email templates')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminEmailsController {
  constructor(
    private readonly templates: AdminEmailTemplatesService,
    private readonly branding: AdminEmailBrandingService,
  ) {}

  @Get('email-templates')
  @view(
    'List email templates',
    'Every email StudiPod sends: candidate emails first, then staff emails, grouped. Says which ones have edited wording.',
  )
  @ApiDataListResponse(HttpStatus.OK, EmailTemplateSummaryDoc, 'The emails.')
  listTemplates(): Promise<EmailTemplateSummaryView[]> {
    return this.templates.list();
  }

  @Get('email-templates/:key')
  @view(
    'Get an email template',
    'The editable fields with their current and default wording, and the placeholders the wording may use.',
    E.templateNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, EmailTemplateDetailDoc, 'The email.')
  getTemplate(@Param('key') key: string): Promise<EmailTemplateDetailView> {
    return this.templates.get(key);
  }

  @Put('email-templates/:key')
  @change(
    'Save an email’s wording',
    'Fields left out keep their wording. Required fields can’t be empty; placeholders must be ones this email has. Only wording that differs from the default is stored, so wording put back to the default follows future default changes. Takes effect within a minute.',
    E.validation,
    E.templateInvalid,
    E.templateNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, EmailTemplateDetailDoc, 'The saved email.')
  saveTemplate(
    @Param('key') key: string,
    @Body() body: SaveEmailTemplateDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailTemplateDetailView> {
    return this.templates.save(key, body.fields, admin, requestContext(request));
  }

  @Delete('email-templates/:key')
  @change(
    'Reset an email to the default wording',
    'Succeeds when the wording is already the default.',
    E.templateNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, EmailTemplateDetailDoc, 'The email with its default wording.')
  resetTemplate(
    @Param('key') key: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailTemplateDetailView> {
    return this.templates.reset(key, admin, requestContext(request));
  }

  @Post('email-templates/:key/preview')
  @HttpCode(HttpStatus.OK)
  @view(
    'Preview an email',
    'Renders the email with sample data. Unsaved wording (`fields`) and unsaved branding (`branding`) are used when sent; otherwise what is saved. Nothing is saved or sent.',
    E.validation,
    E.templateInvalid,
    E.templateNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, RenderedEmailDoc, 'The subject, inbox preview, HTML and text.')
  preview(@Param('key') key: string, @Body() body: PreviewEmailDto): Promise<RenderedEmail> {
    return this.templates.preview(key, {
      ...(body.fields ? { fields: body.fields } : {}),
      ...(body.branding ? { branding: body.branding } : {}),
    });
  }

  @Post('email-templates/:key/test')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Send a test email to myself',
    'Sends the email with sample data, and unsaved wording when given, to the signed-in administrator. The subject starts with [Test].',
    E.validation,
    E.templateInvalid,
    E.templateNotFound,
    E.testNotSent,
  )
  @ApiDataResponse(HttpStatus.OK, TestEmailSentDoc, 'Where it was sent.')
  sendTest(
    @Param('key') key: string,
    @Body() body: SendTestEmailDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<{ sentTo: string }> {
    return this.templates.sendTest(key, body.fields, admin, requestContext(request));
  }

  @Get('email-branding/:audience')
  @view(
    'Get email branding',
    '`candidate` (webapp emails) or `staff` (admin emails): colours, logo, banner, the Need help card, social links and footer text. The defaults until someone saves.',
    E.audienceNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The branding.')
  getBranding(@Param('audience') audience: string): Promise<EmailBrandingView> {
    return this.branding.get(parseAudience(audience));
  }

  @Put('email-branding/:audience')
  @change(
    'Save email branding',
    'Replaces the colours, banner switch, Need help card, social links and footer text. Text colours are chosen automatically for readability. Takes effect within a minute.',
    E.validation,
    E.audienceNotFound,
  )
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The saved branding.')
  saveBranding(
    @Param('audience') audience: string,
    @Body() body: SaveEmailBrandingDto,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.branding.save(parseAudience(audience), body, admin, requestContext(request));
  }

  @Put('email-branding/:audience/logo')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Upload the email logo',
    'multipart/form-data with one file in the "image" field: PNG, JPG or WebP, at most 5 MB, at least 120 px wide. Saved as a PNG (transparency kept) no larger than 1200×400, without metadata.',
    E.imageMissing,
    E.imageTooLarge,
    E.imageInvalid,
    E.storageUnavailable,
    E.audienceNotFound,
  )
  @ApiConsumes('multipart/form-data')
  @IMAGE_BODY
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The branding with the new logo.')
  uploadLogo(
    @Param('audience') audience: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.upload(audience, 'logo', admin, request);
  }

  @Delete('email-branding/:audience/logo')
  @change('Use the default email logo', 'Removes the uploaded logo.', E.audienceNotFound)
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The branding with the default logo.')
  removeLogo(
    @Param('audience') audience: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.branding.removeImage(
      parseAudience(audience),
      'logo',
      admin,
      requestContext(request),
    );
  }

  @Put('email-branding/:audience/banner')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @change(
    'Upload the email banner',
    'multipart/form-data with one file in the "image" field: PNG, JPG or WebP, at most 5 MB, at least 600×180 px. Centre-cropped to 1200×360 (shown 600×180) and saved as JPEG without metadata.',
    E.imageMissing,
    E.imageTooLarge,
    E.imageInvalid,
    E.storageUnavailable,
    E.audienceNotFound,
  )
  @ApiConsumes('multipart/form-data')
  @IMAGE_BODY
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The branding with the new banner.')
  uploadBanner(
    @Param('audience') audience: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.upload(audience, 'banner', admin, request);
  }

  @Delete('email-branding/:audience/banner')
  @change('Use the default email banner', 'Removes the uploaded banner.', E.audienceNotFound)
  @ApiDataResponse(HttpStatus.OK, EmailBrandingDoc, 'The branding with the default banner.')
  removeBanner(
    @Param('audience') audience: string,
    @CurrentAdministrator() admin: Admin,
    @Req() request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.branding.removeImage(
      parseAudience(audience),
      'banner',
      admin,
      requestContext(request),
    );
  }

  private upload(
    audience: string,
    kind: EmailImageKind,
    admin: Admin,
    request: FastifyRequest,
  ): Promise<EmailBrandingView> {
    return this.branding.upload(
      parseAudience(audience),
      kind,
      request,
      admin,
      requestContext(request),
    );
  }
}
