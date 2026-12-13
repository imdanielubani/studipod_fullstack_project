# Study groups and plans: administrator guide

Study groups are groups candidates create in the webapp to prepare for an exam together, each
with its own group chat. In the admin dashboard they live under **Sidebar › Study groups**:

| Page             | Address              | What it is for                                                   |
| ---------------- | -------------------- | ---------------------------------------------------------------- |
| **Study groups** | `/groups`            | Every group, searchable, with its status, owner and open reports |
| **A group**      | `/groups/<group id>` | Overview, members, reports about it and its chat, and history    |

Plans (Free and Plus) are set on each candidate's profile: **Users › a candidate › Profile ›
Plan**.

## Who can do what

| Permission      | Allows                                                                                  |
| --------------- | --------------------------------------------------------------------------------------- |
| `groups.view`   | Open the list and every group, with its members, history and reports                    |
| `groups.manage` | Suspend, restore and delete groups, remove members, change the owner, resolve reports   |
| `users.manage`  | Change a candidate's plan (with `users.view`)                                           |
| `users.view`    | Also shows the **Exam** filter on the list (the exam names come from the Users filters) |

Without `groups.manage` every group opens read only. Every change asks for a reason (up to
1,000 characters), which is kept in the audit log and in the group's history with your name.

## Privacy

Messages in a group chat are private. The admin dashboard never shows them. When someone
reports messages from a group chat, the report goes to **Moderation** like any other report
(it says which group it came from, linked when you have `groups.view`), and the group page
links to it.

## The list

Tabs show **All**, **Active**, **Suspended** and **Deleted** with their counts; the counts
follow the search and filters. Search by group name, or by the owner's name, email or user ID
(`usr_…`). Emails and user IDs must match exactly. Filter by exam and by who can join (**Open**
or **Invite only**). Each row shows the members against the limit (for example "6 of 50") and
how many reports are still open: Moderation cases about the chat and reports about the group
itself.

## A group

- **Overview**: the description, exam, who can join, pending invitations, when it was created
  and last changed, and when it was suspended or deleted.
- **Members**: everyone with their role (Owner, Moderator, Member) and when they joined; the
  owner is first.
- **Chat reports**: Moderation cases about messages in the group chat, newest first. Each opens
  in Moderation.
- **Group reports**: what candidates reported about the group itself (for example its name or
  description), newest first: the reason, their details, the full name of the person who
  reported it, when, and whether it's **Open** or **Resolved**. Resolved reports show who
  resolved them, when, and their note. With `groups.manage`, **Resolve** on an open report asks
  for a note (1 to 500 characters, required) and closes it; the open report count drops
  straight away. If someone resolved it first, the dialog says so and nothing changes.
- **History**: what happened to the group, newest first (up to 50 entries), by candidates and
  by administrators, with the reason when there is one.

## Actions

| Action            | Allowed when        | What happens                                                                    |
| ----------------- | ------------------- | ------------------------------------------------------------------------------- |
| Suspend           | Active              | The chat becomes read only and the group leaves Discover. Members are told      |
| Restore           | Suspended           | The group is active again. Members are told                                     |
| Delete            | Active or suspended | The group and its chat disappear for members; pending invitations are withdrawn |
| Remove from group | Not deleted         | The member leaves the group and its chat. The owner can't be removed            |
| Change owner      | Not deleted         | Another member becomes the owner; the previous owner stays as a moderator       |

Deleted groups can't be changed, and their messages are kept for Moderation. If the group
changed while you were working on it (for example someone else suspended it), the dialog says
so and nothing is saved.

## Plans

Every candidate is on **Free** or **Plus**. Billing isn't set up yet, so administrators grant
Plus from the candidate's profile with **Change plan**:

- **Free**: find partners, book sessions and join study groups.
- **Plus**: everything in Free, and they can create study groups (up to 10 at a time).

Changing the plan needs a reason and no emailed code. It takes effect straight away and is
recorded in the audit log ("Plan changed by StudiPod" in the profile's Activity). Moving
someone back to Free stops them creating new groups; groups they already own keep running.
Choosing the plan they're already on changes nothing. The Users list can be filtered by plan.

The dashboard shows a **Study groups** card (active and suspended groups, and how many are
suspended) to administrators with `groups.view`.

## Testing without the backend

With `NEXT_PUBLIC_AUTH_MOCK=true` in development the pages run on eight sample groups kept in
memory for the page load: active, suspended (with a removed member) and deleted groups, some
with reports that match the sample Moderation cases. **Final NMC CBT, March 2027** has one open
and one resolved group report, and **ACCA SBL case study club** has one open group report. The
candidates who own them are on Plus.
