# Study groups

Groups of up to 50 candidates preparing together, each with its own chat in Messages. Routes
`/groups` and `/groups/[groupId]`, inside the [app shell](app-shell.md). Code in
`src/features/groups` (`api/`, `hooks/`, `lib/`, `components/`).

**Where the data comes from** (`api/index.ts`, the same switch as Sessions and Messages):

- **The API** when `NEXT_PUBLIC_API_URL` is set: `api/http-groups-api.ts` (`/v1/groups`).
- **The mock API** with `NEXT_PUBLIC_AUTH_MOCK=true` (`api/mock-groups-api.ts`), answering
  the way studipod-backend does, for the seeded mock account. Its groups live in
  `api/mock-groups-state.ts`, which the mock Messages API reads too, so joining a group adds
  its chat to Messages and leaving takes it away.
- **Without either**, the mock API answers instantly so the screens can be seen.

Every change refreshes Groups and Messages (`['groups']` and `['messages']` query keys), and
a `conversation:updated` event on the chat socket refreshes Groups.

## Rules (from the backend)

| Rule                  | Value                                                                            |
| --------------------- | -------------------------------------------------------------------------------- |
| Create a group        | Verified email and StudiPod Plus; at most 10 owned groups                        |
| Name / description    | 3 to 60 characters / up to 500                                                   |
| Who can join          | Open (needs an exam; listed in Discover) or Invite only                          |
| Members               | Up to 50, including invitations waiting for an answer                            |
| Groups you can join   | Up to 50 (`groups.membership_limit`)                                             |
| Invitations           | Owner and moderators invite partners, up to 20 at a time                         |
| Roles                 | Owner, moderator, member. Every button comes from the API's `can`                |
| Removed members       | Can't rejoin an open group unless invited again (`groups.removed`)               |
| Suspended by StudiPod | Members can read but not write; every change is refused                          |
| Blocks                | A block either way with the owner makes the group "not found" for that candidate |
| Reports               | Members who aren't the owner, and visitors to an open, active group; once each   |

`GET /v1/groups` says whether the candidate can create a group (`canCreate`,
`cantCreateReason`: `emailNotVerified`, `planRequired`, `groupLimit`). Create group always
shows; when creating isn't allowed it explains why (See plans, Verify email, or the 10 owned
groups limit). The same popup answers `groups.plan_required`, `groups.email_not_verified` and
`groups.limit_reached` from the API. The candidate's plan comes from the session
(`candidate.plan`, Free when an older API leaves it out) and also drives the shell's plan
labels and the Upgrade card.

## Groups page

Header with Create group (phones: a floating button above the tab bar), then three tabs. The
tab lives in the address: `/groups?tab=invitations` (the backend's notification link) and
`/groups?tab=discover` open those tabs.

- **My groups:** cards with the initials, name, exam, who can join, members out of 50, your
  role, Full and Suspended. Empty: Create group or Discover groups.
- **Invitations:** who invited you and when, Accept (joins and opens the chat in Messages)
  and Decline (the inviter isn't told).
- **Discover:** open groups for the candidate's exams, filtered by exam when they have more
  than one, 20 at a time with Show more, and Join. No exams yet: Go to My exams.

`GET /groups/discover` lists only open groups the candidate isn't in, which is what this tab
shows. Home › Study groups asks it with `includeJoined=true` instead (`useHomeGroups`): the
active groups for their exams they are already in come first, invite-only ones included, with
`myRole` and `conversationId` set, then the open ones they could join, each part biggest
first, and `total` counts both. So a group joined from Home stays there, as Open, after a
reload. The development mock answers the parameter the same way.

Each list has a skeleton, an empty state with an action, and an error with Try again (and a
reference when the API gives one). Offline, a refused change says "You're offline".

## Create and edit

One popup for both: name (3 to 60), description with a counter (up to 500), who can join as
two cards (Open needs an exam from My exams; Invite only can have none), then Create group
or Save changes. Field errors show under each field, including the API's. After creating, the
group's page opens.

## A group's page

- **Header card:** initials, name, exam, who can join and the date it was created; members,
  your role, Full and Suspended; Open chat (members), Invite partners, Edit, Join or Accept
  and Decline, and ⋯ with Edit, Report group, Leave group and Delete group, each only when
  `can` allows it (Report group: see below).
- **About:** the description, exam, who can join and members. Visitors also see who runs it.
- **Members** (members only): owner, moderators, then members, with You. ⋯ per person: Make
  moderator or Remove as moderator and Make owner (owner), Remove from group (owner: anyone;
  moderators: members). Make owner and Remove ask first.
- **Invitations waiting** (owner and moderators): who, invited by whom and when, Cancel.
- **Visitors** (an open group, or someone holding an invitation) get the group's summary,
  its owner and member count but no member list, with Join or Accept and Decline.
- **Leave** asks first. An owner with other members must hand the group on first: Leave
  explains this (and so does `groups.owner_must_transfer` from the API). The last member
  leaving deletes the group.
- **Delete** (owner) asks first; it is gone for every member.
- **Report group** (members who aren't the owner, and visitors to an open, active group):
  what's wrong (Spam, Harassment, Offensive, Something else), details for Something else
  (required, up to 500 characters), and Also leave this group for members. It sends
  `POST /groups/<id>/report` (`{ reason, details?, alsoLeave? }`, 204). Report sent says
  thanks; reporting and leaving goes back to Groups. A second report gets
  `groups.already_reported` and a friendly "Already reported" note; the owner can't report
  (`groups.owner_cannot_report`).
- **Suspended:** "This group is suspended. Members can read but not write." Actions that
  change the group are hidden by `can`.
- A group that doesn't exist, or that the candidate can't see, is the in-shell Page not found.

## Invite partners

Search the candidate's partners, tick up to 20 (fewer when the group has fewer places),
Send invitations. Partners already in the group or invited show so. The API may skip some
(already in it, already invited, not a partner any more); a toast names them.

## Group chats in Messages

Live group chats come from `/v1/messages` (`kind: "group"`, `group`, `partner: null`), with
each message's `sender` and their role now. See [Messages](messages.md). The chat names the
sender ("Chidi Okafor · Moderator"), the list previews "Chidi: …", group messages are only
ever "Sent", and there is no typing or online status. Group info shows the members from the
Groups API, Mute, Leave group (which asks first, like here), Report group and View group
page. Reporting a group message sends its `messageIds`. Messages from people you blocked
show collapsed until you choose Show message (`senderBlockedByYou`).

## Notifications

`group.message` (the chat), `group.mention` (the chat, even when muted), `group.invited`
(Groups › Invitations), `group.suspended` and `group.restored` (the group's page),
`group.made-moderator`, `group.no-longer-moderator`, `group.made-owner` and, for owners and
moderators, `group.member-joined` (the group's page), and `group.removed` and `group.deleted`
(Groups). Their links come from the API. Membership notices sit under **Study groups** in
Settings › Notifications; mentions stay under Messages. See [notifications](notifications.md).

## Motion

Cards and members enter in a stagger; the tab panel rises in when it changes; banners fade
in; the header card and its initials pop. Reduced motion turns them into plain fades.

## Tests

`tests/unit/features/groups/`: API schemas and errors, the mock's rules (create gate, join and
leave, roles, removed, limits, reports), the Groups page states and create gate, the group
page's actions from `can`, Report group, and the visitor view. Messages mapping of group chats and senders is in
`tests/unit/features/messaging/`.
