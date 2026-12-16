# Moderation: administrator guide

Moderation is where reports from candidates are reviewed and decided. Candidates report each
other from **Messages** (a whole person or chosen messages) and from **Find partners**. When a
candidate blocks someone, that comes here too, as a block alert (see
[Block alerts](#block-alerts)). In the admin dashboard it lives under **Sidebar › Moderation**,
with three pages:

| Page        | Address               | What it is for                                                            |
| ----------- | --------------------- | ------------------------------------------------------------------------- |
| **Queue**   | `/moderation`         | Open reports and block alerts, most serious first, each with its own page |
| **Blocks**  | `/moderation/blocks`  | Who blocked whom, and people blocked by three or more candidates          |
| **History** | `/moderation/history` | Every decision made, and the appeals against them                         |

Each report opens on its own page (`/moderation/<report id>`). Each candidate's profile
(**Users › a candidate › Moderation**) lists the reports about them, the decisions, any
messaging restriction and how many people blocked them. The **Moderation** badge in the
sidebar counts open reports.

## Who can do what

| Permission            | Allows                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `moderation.view`     | Open all three pages, every report, and the Moderation tab on profiles                    |
| `moderation.manage`   | Assign, escalate, decide and close reports, answer appeals, and open a report from Blocks |
| `moderation.messages` | Ask to read the reported private messages of a report (with a reason and an emailed code) |

Escalated reports are decided or sent back by a **Super Admin** only. Without
`moderation.manage` every page opens read only.

## Privacy rules

- **People who report are never shown.** A report says how many people reported it, never who.
- **People who block are never shown on a report either**, only how many. The person blocked is
  never told, by them or by us.
- **Private messages stay hidden.** The Evidence tab shows how many messages were reported and
  when, not what they say. To read them, choose **Ask for access**, give a reason and enter the
  code we email you. Access lasts **30 minutes**, covers only the reported messages, is written
  to the audit log, and every other Super Admin is emailed. You can't select or copy the text,
  and each message carries your name as a watermark. A photo or PDF sent with a reported
  message has **Open** (a new tab) and **Download** (saved under its name); both links stop
  working when access ends, so download a file only when the review needs it. **End access**
  hides them again straight away. A message the sender edited shows **Edited** and what it said
  before; one they deleted for everyone still shows its text, marked **Deleted by the sender**.
- **The person reported sees only the outcome** and the reason category, never your note or
  your name.

## The queue

Reports are grouped: a new report about the same person, from the same place, joins the open
report instead of starting another, as long as that report is still waiting for a decision
(submitted, under review or escalated). Once a report is decided, a new report about them
opens a new one. Severity follows the reason:

| Reason                         | Severity | Due within |
| ------------------------------ | -------- | ---------- |
| Harassment                     | High     | 4 hours    |
| Offensive, fake profile, other | Medium   | 24 hours   |
| Spam, didn't show up           | Low      | 48 hours   |

Overdue and escalated reports come first, then by severity, then by due time. Use the tabs
(**All**, **Users**, **Messages**), the search (report ID, name or user ID) and **Handled by**
(anyone, you, no one yet, or a colleague).

## Block alerts

Every time a candidate blocks someone, the StudiPod team is let know here. Candidates block from
Find partners, Discover, a profile, partner requests and Messages, with **Delete and block** on
a message request, and with **Also block** when they report someone (from Find partners,
Messages or a study group's chat).

- **One block** joins the open report about that person, or opens one with the reason
  **Blocked by a candidate**. It is a lower priority than a report: **Low**, due within
  **72 hours**, so it comes after reports of the same severity. The first report about them
  replaces the reason with the report's.
- **Report and Also block** counts once: the report is the alert, and the block is listed on
  it marked "sent with a report".
- **Repeated blocks:** when **3 different people** block the same person within **30 days**,
  the report is raised to **High** (due within 4 hours) and flagged **Repeated blocks** in the
  queue and on the Evidence tab, and the History tab shows "Raised to high for repeated
  blocks". Blocks on a report that was already decided don't count again. Like an urgent
  report, it goes to the top of the queue and the Moderation badge updates at once for
  everyone with Moderation access. There is no email.
- **What you see:** the queue's second line ("Blocked by 3 people", or "Harassment · 1 block"),
  the **Blocked by** count on the Report card ("3 people, not shown"), and on the Evidence tab
  one line per block: where (Find partners, Discover, their profile, partner requests or
  Messages), what it happened in when there was something (their conversation, deleting a
  message request, or a study group chat), when, and **unblocked** with the date if they
  unblocked later. Unblocking never removes the line.
- Blocks made by an administrator or by StudiPod itself don't alert.

To decide a report that only blocks brought in, pick the reason category that fits what you
found (it starts on **Something else**).

## A report

Reports come from Find partners, Messages, the chats of **Study groups** and the session
feedback screen ("Session feedback"); each report on a case says where it was made. A report from a group chat names the group on the Evidence tab
("From study group" and its name, with how many reports came from its chat). With
`groups.view` the name links to the group's page; without it, it's plain text. A group's page
(**Study groups › a group › Chat reports**) links back to the cases about its chat.

A report moves through **Submitted** (no one assigned), **Under review** (someone is handling
it), **Escalated** (waiting for a Super Admin), **Decided** and **Closed**. The **Progress**
card on the right shows where it is.

- **Assign** or **Assign to me** starts the review.
- **Escalate** (with a reason) when you're not sure, or it's too serious to decide alone. A
  Super Admin decides it, or **sends it back** with advice to the person who escalated it.
- **Decision** tab: choose one, pick the reason category and write your reason.

| Decision           | What happens                                                               | Code |
| ------------------ | -------------------------------------------------------------------------- | ---- |
| Dismiss            | No rule broken. The report closes at once and is kept as an earlier report | No   |
| Send a warning     | They're told by email. Nothing else changes                                | No   |
| Restrict messaging | No messages for 1, 3, 7, 14 or 30 days. Booked sessions are not affected   | Yes  |
| Suspend account    | Signed out everywhere until an admin reactivates them                      | Yes  |
| Block account      | Signed out for good; they can't make a new account with the same email     | Yes  |

"Code" means the change waits for the 6-digit code emailed to you. Five wrong codes lock your
account for 15 minutes. After any decision except Dismiss, choose **Close report**: the people
who reported it are told it was dealt with, and it moves to History.

If someone else decided the report while you were working on it, the screen says so and
nothing is saved.

## Blocks

**Blocked by several people** lists candidates blocked by three or more people right now, with
their open and closed reports. Their blocks have already reached the queue as block alerts, so
**Open report** usually goes straight to it. From the row menu you can open their profile, open their report, or
**Open a report** about them (with a reason and details) so it joins the queue. A report you
open counts as a report, not as a candidate reporting, and the report's timeline names you.
**All blocks**
lists every block, newest first. Only the person who blocked someone can undo a block.

## History and appeals

**Decisions** lists every decision, newest first; filter by kind (for example only
suspensions). **Appeals** lists appeals, waiting first. A candidate can appeal once, within
14 days of the decision. Someone other than the administrator who decided must answer it:
**Keep the decision** or **Change the decision** (which lifts a restriction or reactivates the
account), always with a reason. The candidate is told by email.

If an administrator's account is deleted, their decisions and escalations stay, and show
"Deleted administrator" in their place.

## Testing without the backend

With `NEXT_PUBLIC_AUTH_MOCK=true` in development the pages run on sample data kept in memory
for the page load. The emailed code is always `123456`, and you are signed in as a Super Admin.
