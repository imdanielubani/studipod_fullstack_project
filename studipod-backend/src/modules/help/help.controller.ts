import { Controller, Get, HttpStatus, Param, Query, Req, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { HelpSearchQueryDto } from './dto/help.dto';
import { HelpArticleDoc, HelpSearchDoc, HelpTopicDoc } from './dto/help.responses';
import { HELP_RULES as RULES } from './help.constants';
import { HELP_DOC_ERRORS as E } from './help.docs';
import { HelpService } from './help.service';
import {
  matchesEtag,
  type HelpSearchView,
  type PublicArticleView,
  type PublicTopicView,
} from './help-views';

const CACHE_CONTROL = `public, max-age=${RULES.cacheSeconds}, stale-while-revalidate=${RULES.staleSeconds}`;
const IF_NONE_MATCH = ApiHeader({
  name: 'If-None-Match',
  required: false,
  description: 'The ETag of a copy you already have: answered with 304 and no body when unchanged.',
});
const NOT_MODIFIED = ApiResponse({ status: HttpStatus.NOT_MODIFIED, description: 'Unchanged.' });

/**
 * Help & support in the webapp: visible topics with their published articles, an article
 * and search. Anyone can read them, signed in or not. Drafts never appear here. Responses
 * may be cached for a minute and carry an ETag.
 */
@ApiTags('Help centre')
@Controller({ path: 'help', version: '1' })
export class HelpController {
  constructor(private readonly help: HelpService) {}

  @Get('topics')
  @IF_NONE_MATCH
  @ApiOperation({
    summary: 'List the help topics',
    description:
      'Visible topics in order, each with its published articles in order. Topics with no published article are left out. Articles with isListed false are found by search and links only.',
  })
  @ApiDataListResponse(HttpStatus.OK, HelpTopicDoc, 'The topics.')
  @NOT_MODIFIED
  @ApiErrorResponses(E.rateLimited)
  async topics(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<PublicTopicView[] | undefined> {
    const { items, etag } = await this.help.topics();
    return cached(request, reply, etag, items);
  }

  @Get('search')
  @IF_NONE_MATCH
  @ApiOperation({
    summary: 'Search help articles',
    description:
      'Published articles containing every word typed (any case, accents ignored), best first: title matches, then summaries, then the text.',
  })
  @ApiDataResponse(HttpStatus.OK, HelpSearchDoc, 'The matches.')
  @NOT_MODIFIED
  @ApiErrorResponses(E.validation, E.rateLimited)
  async search(
    @Query() query: HelpSearchQueryDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<HelpSearchView | undefined> {
    const { result, etag } = await this.help.search(
      query.q,
      query.limit ?? RULES.searchDefaultLimit,
    );
    return cached(request, reply, etag, result);
  }

  @Get('articles/:slug')
  @ApiParam({ name: 'slug', example: 'cancel-reschedule' })
  @IF_NONE_MATCH
  @ApiOperation({
    summary: 'Read a help article',
    description: 'The published text in Markdown, its topic and related articles.',
  })
  @ApiDataResponse(HttpStatus.OK, HelpArticleDoc, 'The article.')
  @NOT_MODIFIED
  @ApiErrorResponses(E.publicNotFound, E.rateLimited)
  async article(
    @Param('slug') slug: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<PublicArticleView | undefined> {
    const { article, etag } = await this.help.article(slug);
    return cached(request, reply, etag, article);
  }
}

/** Sets the caching headers; an unchanged copy gets 304 and no body. */
function cached<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  value: T,
): T | undefined {
  reply.header('Cache-Control', CACHE_CONTROL);
  reply.header('ETag', etag);
  if (matchesEtag(request.headers['if-none-match'], etag)) {
    reply.status(HttpStatus.NOT_MODIFIED);
    return undefined;
  }
  return value;
}
