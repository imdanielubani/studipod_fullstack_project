import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { HelpFeedbackDto } from '../../modules/help/dto/help.dto';
import { MyHelpFeedbackDoc } from '../../modules/help/dto/help.responses';
import {
  HelpFeedbackService,
  type MyHelpFeedbackView,
} from '../../modules/help/help-feedback.service';
import { HELP_DOC_ERRORS as HELP } from '../../modules/help/help.docs';
import { FEEDBACK_DOC_ERRORS as AUTH } from '../feedback/feedback.docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';

const SLUG = ApiParam({ name: 'slug', example: 'cancel-reschedule' });

/**
 * "Was this helpful?" under a Help article in the webapp. Help & support is for signed-in
 * candidates, so each has one answer per article, which they may change. A comment is only
 * kept with a "No". Support › Help centre shows the counts and comments.
 */
@ApiTags('Help centre')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'help/articles', version: '1' })
@UseGuards(CandidateAuthGuard)
export class HelpFeedbackController {
  constructor(private readonly feedback: HelpFeedbackService) {}

  @Get(':slug/feedback')
  @SLUG
  @ApiOperation({
    summary: 'My answer to "Was this helpful?"',
    description: 'All fields are null before the candidate answers.',
  })
  @ApiDataResponse(HttpStatus.OK, MyHelpFeedbackDoc, 'The answer.')
  @ApiErrorResponses(AUTH.unauthenticated, HELP.publicNotFound, AUTH.rateLimited)
  mine(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('slug') slug: string,
  ): Promise<MyHelpFeedbackView> {
    return this.feedback.mine(candidate.id, slug);
  }

  @Post(':slug/feedback')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  @SLUG
  @ApiOperation({
    summary: 'Answer "Was this helpful?"',
    description:
      'Saves "Yes" or "No", replacing an earlier answer. A comment of up to 500 characters is kept only with a "No".',
  })
  @ApiDataResponse(HttpStatus.OK, MyHelpFeedbackDoc, 'Saved.')
  @ApiErrorResponses(HELP.validation, AUTH.unauthenticated, HELP.publicNotFound, AUTH.rateLimited)
  give(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('slug') slug: string,
    @Body() body: HelpFeedbackDto,
  ): Promise<MyHelpFeedbackView> {
    return this.feedback.give(candidate.id, slug, body);
  }
}
