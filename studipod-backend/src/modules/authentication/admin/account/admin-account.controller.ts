import {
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
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { StrictRateLimit } from '../../../../common/decorators/strict-rate-limit.decorator';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../../../common/swagger/api-docs';
import { requestContext } from '../../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../admin-session.service';
import { AdminAuthGuard, CurrentAdministrator } from '../guards/admin-auth.guard';
import { ADMIN_ACCOUNT_DOC_ERRORS as E } from './admin-account.docs';
import {
  AdminAccountSessionsService,
  type AccountSessionView,
} from './admin-account-sessions.service';
import { AdminPasswordChangeService } from './admin-password-change.service';
import { AdminPhotoService } from './admin-photo.service';
import { AdminProfileService, type AccountProfileView } from './admin-profile.service';
import { AdminSignInActivityService, type SignInEventView } from './admin-sign-in-activity.service';
import { ChangePasswordDto, UpdateProfileDto } from './dto/admin-account.dto';
import {
  AccountProfileDoc,
  AccountSessionDoc,
  AccountSignInEventDoc,
  PasswordChangedDoc,
  SignedOutSessionsDoc,
} from './dto/admin-account.responses';

/**
 * The signed-in administrator's own account: My profile and Security.
 * Contract: studipod-admin-dashboard/docs/api/admin-account-contract.md
 */
@ApiTags('Admin account')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/me', version: '1' })
@UseGuards(AdminAuthGuard)
export class AdminAccountController {
  constructor(
    private readonly profiles: AdminProfileService,
    private readonly sessions: AdminAccountSessionsService,
    private readonly activity: AdminSignInActivityService,
    private readonly passwords: AdminPasswordChangeService,
    private readonly photos: AdminPhotoService,
  ) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get my profile' })
  @ApiDataResponse(HttpStatus.OK, AccountProfileDoc, 'Your profile.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  getProfile(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
  ): Promise<AccountProfileView> {
    return this.profiles.getProfile(administrator);
  }

  @Patch('profile')
  @ApiOperation({
    summary: 'Update my profile',
    description:
      'Names are required. Omit displayName, jobTitle or phone to keep them; send null (or an empty string) to remove them. Email, roles and status cannot be changed here.',
  })
  @ApiDataResponse(HttpStatus.OK, AccountProfileDoc, 'The updated profile.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  updateProfile(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Body() body: UpdateProfileDto,
    @Req() request: FastifyRequest,
  ): Promise<AccountProfileView> {
    return this.profiles.updateProfile(administrator, body, requestContext(request));
  }

  @Put('photo')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Upload or replace my profile photo',
    description:
      'multipart/form-data with one file in the "photo" field: JPG, PNG or WebP, at most 5 MB, at least 128 px on the shorter side. The photo is rotated upright, cropped to a centred square, resized to 512 px and saved as WebP without its metadata (camera details and location are removed). Returns the updated profile.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: { photo: { type: 'string', format: 'binary', description: 'The image file.' } },
    },
  })
  @ApiDataResponse(HttpStatus.OK, AccountProfileDoc, 'The updated profile, with the new photoUrl.')
  @ApiErrorResponses(
    E.photoMissing,
    E.photoTooLarge,
    E.photoInvalid,
    E.storageUnavailable,
    E.unauthenticated,
    E.rateLimited,
  )
  async uploadPhoto(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<AccountProfileView> {
    await this.photos.upload(administrator, request, requestContext(request));
    return this.profiles.getProfile(administrator);
  }

  @Delete('photo')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove my profile photo',
    description: 'Other admins see your initials again. Succeeds when there is no photo.',
  })
  @ApiNoContentResponse({ description: 'Removed. No body.' })
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  removePhoto(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.photos.remove(administrator, requestContext(request));
  }

  @Get('sessions')
  @ApiOperation({
    summary: 'List my active sessions',
    description: 'Signed-in devices that are not signed out or idle. This device is first.',
  })
  @ApiDataListResponse(HttpStatus.OK, AccountSessionDoc, 'Your active sessions.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  listSessions(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
  ): Promise<AccountSessionView[]> {
    return this.sessions.list(administrator);
  }

  @Post('sessions/sign-out-others')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign out all my other sessions',
    description: 'Every session except this one. No request body.',
  })
  @ApiDataResponse(HttpStatus.OK, SignedOutSessionsDoc, 'How many sessions were signed out.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  signOutOtherSessions(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Req() request: FastifyRequest,
  ): Promise<{ signedOutCount: number }> {
    return this.sessions.signOutOthers(administrator, requestContext(request));
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Sign out one of my other sessions',
    description:
      'Ends that session at once. Signing out an already-ended session succeeds. To end this session, use Sign out.',
  })
  @ApiNoContentResponse({ description: 'Signed out. No body.' })
  @ApiErrorResponses(E.sessionNotFound, E.currentSession, E.unauthenticated, E.rateLimited)
  signOutSession(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Param('sessionId') sessionId: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.sessions.signOut(administrator, sessionId, requestContext(request));
  }

  @Get('sign-in-activity')
  @ApiOperation({
    summary: 'List my sign-in activity',
    description:
      'Sign-ins, failed attempts (wrong password, wrong code, locked) and password changes from the last 30 days, newest first.',
  })
  @ApiDataListResponse(HttpStatus.OK, AccountSignInEventDoc, 'Your recent sign-in events.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  listSignInActivity(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
  ): Promise<SignInEventView[]> {
    return this.activity.list(administrator);
  }

  @Post('sign-in-activity/:eventId/report')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Report a failed sign-in as "This wasn\'t me"',
    description:
      'Flags the attempt and emails the Super Admins. Reporting it again changes nothing. No request body.',
  })
  @ApiNoContentResponse({ description: 'Reported. No body.' })
  @ApiErrorResponses(E.signInEventNotFound, E.unauthenticated, E.rateLimited)
  reportSignInEvent(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Param('eventId') eventId: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.activity.report(administrator, eventId, requestContext(request));
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Change my password',
    description:
      'Needs the current password. Signs out every other session; this one stays signed in. Wrong current passwords count towards the sign-in lock.',
  })
  @ApiDataResponse(HttpStatus.OK, PasswordChangedDoc, 'Password changed.')
  @ApiErrorResponses(
    E.validation,
    E.currentPasswordIncorrect,
    E.passwordPolicy,
    E.accountLocked,
    E.unauthenticated,
    E.rateLimited,
  )
  changePassword(
    @CurrentAdministrator() administrator: AuthenticatedAdministrator,
    @Body() body: ChangePasswordDto,
    @Req() request: FastifyRequest,
  ): Promise<{ otherSessionsSignedOut: number }> {
    return this.passwords.changePassword(administrator, body, requestContext(request));
  }
}
