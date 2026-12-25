import { Controller, Get, HttpStatus, Param, Req, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  ApiDataListResponse,
  ApiDataResponse,
  ApiErrorResponses,
} from '../../common/swagger/api-docs';
import { LegalDocumentDoc, LegalSummaryDoc } from './dto/legal.responses';
import { LegalDocumentsService } from './legal-documents.service';
import { LEGAL_KEYS, LEGAL_RULES as RULES } from './legal.constants';
import { LEGAL_DOC_ERRORS as E } from './legal.docs';
import { matchesEtag, type LegalDocumentView, type LegalSummaryView } from './legal-views';

const CACHE_CONTROL = `public, max-age=${RULES.cacheSeconds}, stale-while-revalidate=${RULES.staleSeconds}`;
const IF_NONE_MATCH = ApiHeader({
  name: 'If-None-Match',
  required: false,
  description: 'The ETag of a copy you already have: answered with 304 and no body when unchanged.',
});
const NOT_MODIFIED = ApiResponse({ status: HttpStatus.NOT_MODIFIED, description: 'Unchanged.' });

/**
 * The legal documents everyone can read, signed in or not (Terms & privacy in the webapp,
 * and the sign-up page). Only published versions: drafts never appear here. Responses may
 * be cached for a minute and carry an ETag.
 */
@ApiTags('Legal documents')
@Controller({ path: 'legal', version: '1' })
export class LegalController {
  constructor(private readonly documents: LegalDocumentsService) {}

  @Get()
  @IF_NONE_MATCH
  @ApiOperation({
    summary: 'List the legal documents',
    description:
      'Every published document in reading order, with its title, version and when it was published (shown as "Last updated").',
  })
  @ApiDataListResponse(HttpStatus.OK, LegalSummaryDoc, 'The documents.')
  @NOT_MODIFIED
  @ApiErrorResponses(E.rateLimited)
  async list(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LegalSummaryView[] | undefined> {
    const { items, etag } = await this.documents.list();
    return cached(request, reply, etag, items);
  }

  @Get(':key')
  @ApiParam({ name: 'key', enum: LEGAL_KEYS, example: 'terms' })
  @IF_NONE_MATCH
  @ApiOperation({
    summary: 'Read a legal document',
    description: 'The published version in Markdown. Render it without raw HTML.',
  })
  @ApiDataResponse(HttpStatus.OK, LegalDocumentDoc, 'The document.')
  @NOT_MODIFIED
  @ApiErrorResponses(E.publicNotFound, E.rateLimited)
  async get(
    @Param('key') key: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LegalDocumentView | undefined> {
    const { document, etag } = await this.documents.get(key);
    return cached(request, reply, etag, document);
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
