import {
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import { SESSIONS_DOC_ERRORS as E } from './sessions.docs';
import { SessionRoomService, type RoomJoinView } from './session-room.service';

class RoomJoinDoc {
  @ApiProperty({
    example: '2026-12-16T18:00:40.000Z',
    description: 'When the candidate first joined the room for this session.',
  })
  joinedAt!: string;
  @ApiProperty({
    example: true,
    description: 'False when they had joined before (a reload or another device).',
  })
  isFirstJoin!: boolean;
}

/** Webapp Sessions › the session room. Every route needs the candidate access token. */
@ApiTags('Sessions')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'sessions', version: '1' })
@UseGuards(CandidateAuthGuard)
export class SessionRoomController {
  constructor(private readonly room: SessionRoomService) {}

  @Post(':id/room/join')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  @ApiOperation({
    summary: 'Join the session room',
    description:
      'Records that the candidate joined the room of a booked session, from when Join opens (Booking settings) until the end. Only the first join counts. Two minutes after the start (or after this join, when later), everyone else booked in who hasn’t joined gets `session.partner-waiting` ("Sarah Okafor is waiting for you", in-app and push), once per session; never between people who blocked each other.',
  })
  @ApiDataResponse(HttpStatus.OK, RoomJoinDoc, 'Joined (or already joined).')
  @ApiErrorResponses(E.unauthenticated, E.notFound, E.notAllowed, E.roomClosed, E.rateLimited)
  join(
    @CurrentCandidate() candidate: AuthenticatedCandidate,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<RoomJoinView> {
    return this.room.join(candidate.id, id);
  }
}
