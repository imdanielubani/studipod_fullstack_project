import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { StrictRateLimit } from '../../common/decorators/strict-rate-limit.decorator';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import { CandidateAuthGuard, CurrentCandidate } from '../candidate-auth/candidate-auth.guard';
import type { AuthenticatedCandidate } from '../candidate-auth/candidate-session.service';
import {
  ChangeRoleDto,
  CreateGroupDto,
  DiscoverGroupsQueryDto,
  InviteToGroupDto,
  ReportGroupDto,
  TransferGroupDto,
  UpdateGroupDto,
} from './dto/groups.dto';
import {
  DiscoverGroupsDoc,
  GroupDetailDoc,
  GroupInvitationListDoc,
  InviteResultDoc,
  MyGroupsDoc,
} from './dto/groups.responses';
import { GroupMembersService } from './group-members.service';
import { GroupReportsService } from './group-reports.service';
import type {
  DiscoverPageView,
  GroupDetailView,
  InvitationView,
  InviteResultView,
  MyGroupsView,
} from './group-views';
import { GROUPS_DOC_ERRORS as E } from './groups.docs';
import { GroupsService } from './groups.service';

type Candidate = AuthenticatedCandidate;
const EXAMPLE_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const GROUP_ID = ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The group.' });
const UUID = new ParseUUIDPipe();

/**
 * Webapp Groups: study groups for an exam. Creating one needs the Plus plan and a confirmed
 * email; joining needs a confirmed email only. Each group has one chat in Messages.
 */
@ApiTags('Groups')
@ApiBearerAuth('candidateAccessToken')
@Controller({ path: 'groups', version: '1' })
@UseGuards(CandidateAuthGuard)
export class GroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly members: GroupMembersService,
    private readonly reports: GroupReportsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'My groups',
    description:
      'The study groups the candidate is in (newest joined first), whether they can create one (`canCreate`, and `cantCreateReason` when not) and how many invitations wait for them.',
  })
  @ApiDataResponse(HttpStatus.OK, MyGroupsDoc, 'The groups.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  mine(@CurrentCandidate() candidate: Candidate): Promise<MyGroupsView> {
    return this.groups.mine(candidate.id);
  }

  @Get('discover')
  @ApiOperation({
    summary: 'Discover groups',
    description:
      'Open, active groups for `examId` (or every exam in My exams) that the candidate isn’t in, biggest first, 20 a page. Groups whose admin blocked them, or whom they blocked, are left out. With `includeJoined=true` (Home › Study groups) the active groups for those exams they are already in come first, invite-only ones included, each with `myRole` and `conversationId`; `total` counts both. Groups › Discover leaves it out.',
  })
  @ApiDataResponse(HttpStatus.OK, DiscoverGroupsDoc, 'A page of groups.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.rateLimited)
  discover(
    @CurrentCandidate() candidate: Candidate,
    @Query() query: DiscoverGroupsQueryDto,
  ): Promise<DiscoverPageView> {
    return this.groups.discover(candidate.id, query);
  }

  @Get('invitations')
  @ApiOperation({
    summary: 'My group invitations',
    description:
      'Invitations waiting for the candidate’s answer, newest first (active groups only).',
  })
  @ApiDataResponse(HttpStatus.OK, GroupInvitationListDoc, 'The invitations.')
  @ApiErrorResponses(E.unauthenticated, E.rateLimited)
  async invitations(
    @CurrentCandidate() candidate: Candidate,
  ): Promise<{ items: InvitationView[] }> {
    return { items: await this.members.invitations(candidate.id) };
  }

  @Post()
  @ApiOperation({
    summary: 'Create a group',
    description:
      'Needs a confirmed email and the Plus plan; a candidate is the admin of at most 10 groups and is in at most 50. They become its admin (`owner`), and its chat appears in Messages. An open group needs an exam.',
  })
  @ApiDataResponse(HttpStatus.CREATED, GroupDetailDoc, 'The new group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.emailNotVerified,
    E.planRequired,
    E.limitReached,
    E.membershipLimit,
    E.rateLimited,
  )
  create(
    @CurrentCandidate() candidate: Candidate,
    @Body() body: CreateGroupDto,
  ): Promise<GroupDetailView> {
    return this.groups.create(candidate.id, body);
  }

  @Post('invitations/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept an invitation',
    description:
      'The candidate joins the group (a confirmed email needed, at most 50 groups, no block either way with the admin). Plus isn’t needed. It also lets back someone who was removed, when the invitation is from a current admin or moderator.',
  })
  @ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The invitation.' })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.emailNotVerified,
    E.suspended,
    E.full,
    E.membershipLimit,
    E.removed,
    E.invitationClosed,
    E.rateLimited,
  )
  accept(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<GroupDetailView> {
    return this.members.accept(candidate.id, id);
  }

  @Post('invitations/:id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Decline an invitation', description: 'The inviter isn’t told.' })
  @ApiParam({ name: 'id', example: EXAMPLE_ID, description: 'The invitation.' })
  @ApiNoContentResponse({ description: 'Declined.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.invitationClosed, E.rateLimited)
  decline(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.members.decline(candidate.id, id);
  }

  @Get(':id')
  @GROUP_ID
  @ApiOperation({
    summary: 'A group',
    description:
      'Members see the group whole. Anyone else sees an active open group, or a group they hold an invitation to, without the member list (`members` is empty; `owner` (the admin) and `memberCount` are shown). Someone blocked either way with the admin gets a 404. `can` says what the candidate may do.',
  })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.rateLimited)
  detail(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<GroupDetailView> {
    return this.groups.detail(candidate.id, id);
  }

  @Patch(':id')
  @GROUP_ID
  @ApiOperation({
    summary: 'Edit a group',
    description:
      'The admin and moderators: name, about, exam and visibility. Members’ apps reload the group chat.',
  })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.suspended,
    E.rateLimited,
  )
  update(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: UpdateGroupDto,
  ): Promise<GroupDetailView> {
    return this.groups.update(candidate.id, id, body);
  }

  @Delete(':id')
  @GROUP_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a group',
    description:
      'The admin deletes the group (also while suspended). It and its chat disappear for every member; pending invitations are withdrawn.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiErrorResponses(E.validation, E.unauthenticated, E.notFound, E.notAllowed, E.rateLimited)
  remove(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.groups.remove(candidate.id, id);
  }

  @Post(':id/join')
  @GROUP_ID
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Join a group',
    description:
      'Any candidate with a confirmed email joins an active open group with room (no Plus needed), up to 50 groups. A pending invitation lets them join an invite-only group too. Someone removed from the group needs a new invitation.',
  })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.emailNotVerified,
    E.inviteOnly,
    E.alreadyMember,
    E.suspended,
    E.full,
    E.membershipLimit,
    E.removed,
    E.rateLimited,
  )
  join(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
  ): Promise<GroupDetailView> {
    return this.groups.join(candidate.id, id);
  }

  @Post(':id/leave')
  @GROUP_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Leave a group',
    description:
      'The candidate leaves the group and its chat (their messages stay). The admin hands the group on first while others remain; the last member leaving deletes it.',
  })
  @ApiNoContentResponse({ description: 'Left.' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.ownerMustTransfer,
    E.rateLimited,
  )
  leave(@CurrentCandidate() candidate: Candidate, @Param('id', UUID) id: string): Promise<void> {
    return this.groups.leave(candidate.id, id);
  }

  @Post(':id/report')
  @GROUP_ID
  @HttpCode(HttpStatus.NO_CONTENT)
  @StrictRateLimit()
  @ApiOperation({
    summary: 'Report a group',
    description:
      'Reports the whole group to StudiPod (spam, harassment, offensive or other; other needs `details`). Members other than the admin can report it, and so can anyone who could find it in Discover (an active open group, no block either way with its admin); everyone else gets a 404. Confidential: the group never learns who reported it. One open report per candidate per group. `alsoLeave` also takes a member out of the group and its chat, as Leave does.',
  })
  @ApiNoContentResponse({ description: 'Reported (and left, with `alsoLeave`).' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.ownerCannotReport,
    E.alreadyReported,
    E.rateLimited,
  )
  report(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: ReportGroupDto,
  ): Promise<void> {
    return this.reports.report(candidate.id, id, body);
  }

  @Post(':id/invitations')
  @GROUP_ID
  @ApiOperation({
    summary: 'Invite partners',
    description:
      'The admin and moderators invite up to 20 of their partners at once. People who can’t be invited are listed in `skipped` with the reason; everyone invited must fit in the member limit (members plus pending invitations). Each invitee gets a notification.',
  })
  @ApiDataResponse(HttpStatus.CREATED, InviteResultDoc, 'Who was invited and who was skipped.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.suspended,
    E.full,
    E.rateLimited,
  )
  invite(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: InviteToGroupDto,
  ): Promise<InviteResultView> {
    return this.members.invite(candidate.id, id, body);
  }

  @Delete(':id/invitations/:invitationId')
  @GROUP_ID
  @ApiParam({ name: 'invitationId', example: EXAMPLE_ID })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Withdraw an invitation',
    description: 'The admin or a moderator withdraws a pending invitation.',
  })
  @ApiNoContentResponse({ description: 'Withdrawn.' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.invitationClosed,
    E.rateLimited,
  )
  cancelInvitation(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('invitationId', UUID) invitationId: string,
  ): Promise<void> {
    return this.members.cancel(candidate.id, id, invitationId);
  }

  @Delete(':id/members/:userId')
  @GROUP_ID
  @ApiParam({ name: 'userId', example: EXAMPLE_ID })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a member',
    description:
      'The admin removes anyone else; moderators remove plain members. They leave the group chat (their messages stay).',
  })
  @ApiNoContentResponse({ description: 'Removed.' })
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.suspended,
    E.rateLimited,
  )
  removeMember(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('userId', UUID) userId: string,
  ): Promise<void> {
    return this.members.removeMember(candidate.id, id, userId);
  }

  @Patch(':id/members/:userId')
  @GROUP_ID
  @ApiParam({ name: 'userId', example: EXAMPLE_ID })
  @ApiOperation({
    summary: 'Change a member’s role',
    description: 'The admin makes a member a moderator, or a moderator a member again.',
  })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.suspended,
    E.rateLimited,
  )
  changeRole(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Param('userId', UUID) userId: string,
    @Body() body: ChangeRoleDto,
  ): Promise<GroupDetailView> {
    return this.members.changeRole(candidate.id, id, userId, body);
  }

  @Post(':id/transfer')
  @GROUP_ID
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Hand the group on',
    description: 'The admin makes another member the admin and becomes a moderator.',
  })
  @ApiDataResponse(HttpStatus.OK, GroupDetailDoc, 'The group.')
  @ApiErrorResponses(
    E.validation,
    E.unauthenticated,
    E.notFound,
    E.notAllowed,
    E.suspended,
    E.rateLimited,
  )
  transfer(
    @CurrentCandidate() candidate: Candidate,
    @Param('id', UUID) id: string,
    @Body() body: TransferGroupDto,
  ): Promise<GroupDetailView> {
    return this.members.transfer(candidate.id, id, body);
  }
}
