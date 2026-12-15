import { Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { ACCOUNT_DOC_ERRORS as E } from './account.docs';
import { DataExportService, type DataExportView } from './data-export.service';
import { DataExportDoc } from './dto/account.responses';

/** Settings › Download your data. Every route needs the candidate access token. */
@ApiTags('Download your data')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'account/data-export', version: '1' })
@UseGuards(CandidateAuthGuard)
export class DataExportController {
  constructor(private readonly exports: DataExportService) {}

  @Get()
  @ApiOperation({
    summary: 'My latest data request',
    description:
      'The latest request and, while the file is ready, a download link that works for 15 minutes (the emailed one works for 7 days). `status: "none"` when never asked.',
  })
  @ApiDataResponse(HttpStatus.OK, DataExportDoc, 'The latest request.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  current(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<DataExportView> {
    return this.exports.current(candidate.id);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Ask for a copy of my data',
    description:
      'Once a day. The worker builds one JSON file: the account, profile answers (exams included), partners, partner requests, blocks, sessions, the conversations they’re in with only the names they saw, every message they sent, groups, notifications, support tickets, reports and appeals they made. It is kept privately for 7 days and a signed link is emailed. No request body. Audited.',
  })
  @ApiDataResponse(HttpStatus.ACCEPTED, DataExportDoc, 'Requested: status preparing.')
  @ApiErrorResponses(E.unauthenticated, E.dataExportTooSoon, E.rateLimited, E.dataExportUnavailable)
  request(@CurrentCandidate() candidate: AuthenticatedCandidate): Promise<DataExportView> {
    return this.exports.request(candidate.id);
  }
}
