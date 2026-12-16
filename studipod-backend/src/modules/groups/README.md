# Groups

**Status:** in use by webapp Groups (`src/gateway/groups/`, tag "Groups") and admin Group
Management (`src/modules/admin/groups/`, tag "Admin groups").

**Responsibility:** Study groups for an exam: creating, membership, roles, invitations and
the group chat's membership in Messages.

## What lives here

| File                  | What it does                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groups.constants.ts` | Visibilities, roles, limits (name 3 to 60, about 500, 50 members, 10 owned groups, 20 invitations at once), error codes (`groups.*`) and audit actions. |
| `group-rules.ts`      | Pure rules: what each role may do, who may remove whom, why someone can't create a group, spots left, initials, who takes over an erased owner's group. |
| `group-lifecycle.ts`  | Membership changes inside a transaction: add, remove, hand on and delete, keeping the group chat's `conversation_members` in step.                      |
| `group-membership.ts` | Read-only lookups for Messages: who shares an active group with a person ("Partners and study group members").                                          |

The plan (`Free` or `Plus`) lives on `users.plan` (`src/modules/users/account-plan.ts`).
Administrators set it with `PATCH /v1/admin/users/:id/plan`; the webapp reads it from the
session's `candidate.plan`.

## Rules

| Topic        | Rule                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Creating     | A confirmed email and the Plus plan; at most 10 groups owned (deleted ones don't count). `canCreate` and `cantCreateReason` on `GET /v1/groups` say why not.                                                                                                                                                                                                                                                 |
| Visibility   | `open`: listed in Discover for its exam (an exam is required), anyone with a confirmed email joins. `inviteOnly`: by invitation only.                                                                                                                                                                                                                                                                        |
| Joining      | Any active candidate with a confirmed email; Plus isn't needed. Members plus pending invitations can't pass the member limit (50).                                                                                                                                                                                                                                                                           |
| Roles        | Owner (one per group, a partial unique index), moderators and members. Owner and moderators edit and invite; moderators remove plain members; the owner does the rest.                                                                                                                                                                                                                                       |
| Invitations  | To the inviter's partners only, no block either way, one pending per person per group. The invitee gets `group.invited`.                                                                                                                                                                                                                                                                                     |
| Leaving      | The owner hands the group on first while others remain. The last member leaving deletes it.                                                                                                                                                                                                                                                                                                                  |
| Deleting     | Soft: `status = DELETED`, invitations withdrawn, the chat's members removed. Messages stay for Moderation.                                                                                                                                                                                                                                                                                                   |
| Suspension   | By StudiPod only: the chat is read-only, Discover hides it, members can only leave (the owner can delete). Members get `group.suspended` and `group.restored`.                                                                                                                                                                                                                                               |
| Erasure      | An erased owner's groups pass to the longest-standing moderator, else member, or are deleted when nobody is left.                                                                                                                                                                                                                                                                                            |
| History      | `study_group_events`: created, updated, suspended, restored, deleted, ownership transferred and member removed, with the candidate or administrator and the reason.                                                                                                                                                                                                                                          |
| Privacy      | Only members see the member list; anyone else sees the summary, the owner and the member count. A block either way with the owner hides the group (404, Discover, join and accept).                                                                                                                                                                                                                          |
| Removal      | A lead's or StudiPod's removal is kept in `group_removals`: the person can't join the open group again from Discover (`groups.removed`) until a current owner or moderator invites them; accepting clears it.                                                                                                                                                                                                |
| Caps         | 10 owned groups and 50 memberships per candidate (`groups.limit_reached`, `groups.membership_limit`); 50 members plus pending invitations per group (`groups.full`).                                                                                                                                                                                                                                         |
| Concurrency  | Joins, accepts, invitations, leaves, role changes, transfers and removals lock the group row (`SELECT … FOR UPDATE`) and read roles and counts again inside the transaction; creating, joining and accepting also take a per-person advisory lock. A group never has two owners or none.                                                                                                                     |
| Blocks       | Blocks don't hide messages inside a group both people are in: they only stop notifications between them, invitations, and Discover, join and accept for groups whose owner is involved. Messages from someone the reader blocked carry `senderBlockedByYou: true` (one direction only).                                                                                                                      |
| Plan changes | Administrators change a plan with a required reason, and it is audited; there is no emailed code (by design for now).                                                                                                                                                                                                                                                                                        |
| Reports      | `POST /v1/groups/:id/report` reports the whole group (spam, harassment, offensive, other) into `group_reports`: members other than the owner, or anyone who could find it in Discover. One open report per person per group (a partial unique index); confidential. Admins resolve them with a note (`POST /v1/admin/groups/:id/reports/:reportId/resolve`); admins with `groups.view` get `groups:summary`. |

Notifications (group `groups` in Settings; see `src/modules/notifications/README.md`): removed
(`group.removed`), made or no longer a moderator, made the owner, group deleted (every other member)
and, to the owner and moderators, new members (`group.member-joined`, one per group per hour).
None of them names who made the change.

Tables: `study_groups`, `group_members`, `group_invitations`, `group_removals`, `study_group_events`,
`group_reports`, and the group's `conversations` row (`group_id`). Reports about a member go
through their messages (`POST /v1/messages/reports`, source `groups`); the report keeps the
group in `user_reports.group_id`.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
