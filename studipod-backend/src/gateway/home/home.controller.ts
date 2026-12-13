import { Controller, Get, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { HomeDoc } from './dto/home.responses';
import type { HomeView } from './home-summary';
import { HOME_DOC_ERRORS as E } from './home.docs';
import { HomeService } from './home.service';

/**
 * Webapp Home: the figures only Home needs. Everything else on Home comes from the routes
 * that own it (Sessions, Find partners, Groups, Messages, My exams).
 */
@ApiTags('Home')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'home', version: '1' })
@UseGuards(CandidateAuthGuard)
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  @ApiOperation({
    summary: 'Home figures',
    description:
      'This week (Monday to Monday in the candidate’s time zone): booked sessions and minutes practised. And profile completion with what is missing, in onboarding step order then the photo. Read only.',
  })
  @ApiDataResponse(HttpStatus.OK, HomeDoc, 'This week’s figures and the profile.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  summary(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<HomeView> {
    return this.home.summary(candidate.id);
  }
}
