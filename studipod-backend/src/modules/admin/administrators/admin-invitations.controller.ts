import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../../common/swagger/api-docs';
import { requestContext } from '../../../common/utils/request-context';
import { ResetPasswordDto, ResetTokenDto } from '../../authentication/admin/dto/admin-auth.dto';
import { ADMIN_TEAM_DOC_ERRORS as E } from '../team/admin-team.docs';
import { InvitationDoc } from '../team/dto/admin-team.responses';
import { AdminInvitationsService, type InvitationView } from './admin-invitations.service';

/**
 * The page an invitation email opens (`/accept-invite?token=…` on the admin dashboard).
 * Public and strictly rate limited; the token is the only credential.
 */
@ApiTags('Admin authentication')
@Controller({ path: 'admin/auth/invitations', version: '1' })
@StrictRateLimit()
export class AdminInvitationsController {
  constructor(private readonly invitations: AdminInvitationsService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check an invitation link',
    description:
      'Who it is for, their role and who invited them, before the new-password form. Does not use up the link.',
  })
  @ApiDataResponse(HttpStatus.OK, InvitationDoc, 'The invitation is valid.')
  @ApiErrorResponses(E.validation, E.resetLinkInvalid, E.rateLimited)
  validate(@Body() body: ResetTokenDto): Promise<InvitationView> {
    return this.invitations.validate(body.token);
  }

  @Post('accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Accept an invitation by choosing a password',
    description:
      'The password rules of reset-password apply. Uses up the link; then sign in with the password and the emailed code.',
  })
  @ApiNoContentResponse({ description: 'Password set. No body.' })
  @ApiErrorResponses(E.validation, E.passwordPolicy, E.resetLinkInvalid, E.rateLimited)
  accept(@Body() body: ResetPasswordDto, @Req() req: FastifyRequest): Promise<void> {
    return this.invitations.accept(body.token, body.password, requestContext(req));
  }
}
