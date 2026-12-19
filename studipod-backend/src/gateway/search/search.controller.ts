import { Controller, Get, HttpStatus, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { SearchQueryDto } from './dto/search.dto';
import { SearchDoc } from './dto/search.responses';
import { SEARCH_DOC_ERRORS as E } from './search.docs';
import { SearchService } from './search.service';
import type { SearchView } from './search.types';

/**
 * Webapp global search (the search pop-up and the Search page). Pages, settings and help
 * articles are found in the webapp itself; this route covers what lives in the database.
 */
@ApiTags('Search')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'search', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SearchController {
  constructor(private readonly searcher: SearchService) {}

  @Get()
  @ApiOperation({
    summary: 'Search everything',
    description:
      'Finds `q` (2 to 100 characters after trimming, any case, every word must appear) in: **people** by full name (accents ignored), only those the candidate’s Find partners profile would open for: everyone Discover may list (active, email verified, onboarding finished, sharing an exam or, when they chose “Everyone on StudiPod”, a category; never invite only; no block either way) plus partners and people with a request waiting either way, when active, verified, finished and not blocked; **exams** the Exam directory lists, by name (accents ignored) or body; **groups** by name, the candidate’s own and the open ones Groups › Discover would show them (never someone else’s invite-only group); **sessions** the candidate has a seat in, by title or subject; **chats** the candidate’s own, by the other person’s or the group’s name, archived ones included, never a message request waiting for their answer. Each section is ranked: exact name, then names starting with the search, then names where every word starts a word, then names containing it; ties keep each screen’s own order (partners first, the candidate’s exams and groups first, newest sessions and chats first). Up to 100 matches per section are ranked; `cursor` pages through them one section at a time. To search message text use `GET /v1/messages/search`.',
  })
  @ApiDataResponse(HttpStatus.OK, SearchDoc, 'The sections asked for, each ranked.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  search(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Query() query: SearchQueryDto,
  ): Promise<SearchView> {
    return this.searcher.search(candidate.id, query);
  }
}
