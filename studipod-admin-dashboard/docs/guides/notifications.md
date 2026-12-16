# Notifications: administrator guide

Notifications are the messages StudiPod sends to candidates: emails, push notifications to
phones and browsers, and in-app messages in the bell. In the admin dashboard they live under
**Sidebar › Notifications**, with four pages:

| Page               | Address                        | What it is for                                              |
| ------------------ | ------------------------------ | ----------------------------------------------------------- |
| **Templates**      | `/notifications`               | Every message, when it goes out, and whether it is on       |
| **Delivery log**   | `/notifications/delivery-log`  | What was sent today, what was skipped and what failed       |
| **Reminder rules** | `/notifications/reminders`     | When StudiPod reminds candidates about sessions and studies |
| **Announcements**  | `/notifications/announcements` | Send or schedule one message to candidates, and see earlier |

Push and in-app messages are edited on their own page (`/notifications/push/<key>` and
`/notifications/in-app/<key>`). Emails open the email editor under **Settings › Email
templates**, which also holds the email branding.

## Who can do what

| Permission               | Allows                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `notifications.view`     | Open all four pages, every message and the delivery details                            |
| `notifications.manage`   | Publish wording, turn messages off and on, send tests, send again and change the rules |
| `notifications.announce` | Send or schedule announcements (with an emailed code) and cancel scheduled ones        |

Without `notifications.manage` every page opens read only: the menus show **Open** only, the
editor fields are locked and the rules can't change. Every change is written to the audit log
with your name and, where asked, your reason.

## When push isn't set up

Push needs three settings on **both** the API and the worker: `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (for example `mailto:support@studipod.com`). Until
they are added and both are restarted, **Templates** and **Announcements** show a "Push
notifications aren't set up" warning, push messages are skipped and the delivery log shows
them as skipped because push isn't set up. Email and in-app keep working. The worker must be
running for any push or email to be sent at all. The dashboard never shows the key values.

## Templates

The tabs show **Email**, **Push** and **In-app** messages with how many of each there are.
Search by the message name. Each row shows the group, how many were sent in the last 7 days,
when it last changed and its status:

- **Always on**: safety, account and moderation messages. They can be edited but never turned
  off.
- **On** or **Off**: everything else.

The groups are **Messages**, **Study groups**, **Sessions**, **Partners**, **Reminders**, **Announcements** and
**Account**. **Partners** holds "Partner request" (someone asks to be their study partner)
and "Partner request accepted"; **Announcements** holds "Announcement", the message an
announcement is sent with. All three go by push, in-app and email (email templates
`candidate.partner-request`, `candidate.partner-accepted` and `candidate.announcement`). The
announcement wording uses the fields `{announcement title}` and `{announcement message}`,
filled in with what the administrator wrote.

**Study groups** holds what happens to someone's membership: "Removed from a group", "Made a
moderator", "No longer a moderator", "Made the owner", "Group deleted" (push, in-app, and
email for removed, owner and deleted: `candidate.group-removed`, `candidate.group-owner`,
`candidate.group-deleted`) and "New member" (to owners and moderators, one per group each
hour), plus the invitation and suspension notices. They never name who made the change, and
use the field `{group name}`. **Messages** adds "Mentioned in a group" (reaches people even
in a muted group) and "Reaction to a message" (one per message each hour, field
`{reaction}`). **Sessions** adds "Partner waiting in the room" (about 2 minutes after the
start, when their partner joined and they haven't; during quiet hours it follows the
session rule's "ignore quiet hours", otherwise it is skipped, never sent late).
**Partners** adds "Partner request expiring" (24 hours before an unanswered request
expires, with the email `candidate.partner-request-expiring`). Push and in-app only, no
email, for mentions, reactions, new members, role changes and partner waiting.

The **⋯** menu on each row has:

- **Edit**: opens the editor (emails open the email editor).
- **Send a test**: sends the message to your own email with sample details. Only you get it
  and it isn't counted in the delivery log. Tests go by email only for now.
- **Turn off** (with a reason) and **Turn on** (reason optional). Turning off one channel
  keeps the others: turning off the push "Session moved" still sends the email and in-app ones.

## Editing push and in-app wording

The editor has a **Title** and a **Message**, each with a character limit (push 50 and 120,
in-app 60 and 140). **Fields** such as `{first name}` or `{session time}` are filled in for
each person; click one to add it where the cursor is. The **Preview** shows the message with
sample details.

A field that the message doesn't have, a missing `}` or text over the limit shows an error
under the field, and **Publish** stays off until it is fixed. Publishing asks for a reason and
applies to new messages straight away. **Discard** puts back the published wording. If you
leave the page with unpublished changes, the dashboard asks first.

## Delivery log

The log shows today's messages, newest first. **Search** (a name, user id, message name or
`msg_` id) looks back 30 days. **Failed** shows only failures, and the channel filter narrows
to one channel. The header shows how many failed today. What a message said is never kept,
so the log shows what happened, not the wording.

Choose a message to see what happened:

| Status        | What it means                                                                      |
| ------------- | ---------------------------------------------------------------------------------- |
| **Delivered** | It reached them                                                                    |
| **Sending**   | It is on its way, for example after **Send again**                                 |
| **Skipped**   | It wasn't sent, for example they turned it off, quiet hours, or no device for push |
| **Failed**    | It was tried and didn't arrive                                                     |

Some failures can be sent again (the sending service didn't answer, or push stopped working
in their browser): choose **Send again**. Others can't, and the popup says what happens
next, for example "They must change it when they sign in" for an address that doesn't exist.
Password reset and sign-in emails are never sent again: people ask for a new one.

## Reminder rules

**Session**: when the first and second reminders go out before a session, whether people are
told when the room is open, whether "Missed session" is sent, whether people are asked for
feedback after a session ("Rate your session", 15 minutes after a completed session, to each
person who took part and hasn't given feedback; on by default), and whether session reminders
ignore each person's quiet hours. Saving shows the changes for review and asks for a reason.

**Inactivity**: come back reminders after a number of days without studying, and exam day
reminders. These save straight away. People who are suspended, blocked, or asked to be
deleted are never reminded; that can't be changed.

**Billing**: shown as it will work, but billing isn't live yet, so nothing there can change.

**Getting started** (all on by default; saves straight away, no reason asked):

- **Finish setting up**: for people who signed up but haven't finished their profile. The
  first reminder goes 24 hours after sign-up (12 to 72 hours) and the second 3 days after
  (2 to 14 days, and later than the first). In the app, by push and by email; email only
  goes to verified addresses (unverified people get the verification reminders instead).
  They stop once the profile is finished and link to the step where the person left off.
- **Exam countdown**: 30 days and 7 days before the month of each exam a candidate added
  (in the app, by push and by email), and the day before that month starts (in the app and
  by push). Candidates only give the month of their exam, so the countdown runs to the 1st
  of that month and the words say "in March 2027" or "this month". The exam day good luck
  message under Inactivity is separate.
- **Study days**: for people who finished setting up without any study days ahead in
  Availability: 2 days after finishing (1 to 14) and once more after 7 days (2 to 30, later
  than the first). In the app, by push and by email, linking to Availability.
- **Send from**: the local hour (07:00 to 12:00, 09:00 by default) from which these
  notices, new people and the weekly summary go, until 21:00, in each person's own time
  zone. Quiet hours still hold back push.

**Updates** (saves straight away):

- **New people on your exam**: at most once a week, when people Find partners can show
  (verified, finished setting up, not invite only, not blocked) started preparing for the
  same exam, for example "3 new people preparing for Final FRCA". In the app and by push;
  email is off until you turn on **Also send it by email**.
- **New in the Exam directory**: once a day, when exams were added for a person's home
  country in the last 14 days. In the app; push is off until you turn on **Also send it by
  push**. Never by email. People who asked for that exam with Request it get their own
  notice instead.
- **Weekly summary**: Monday morning in each person's time zone: sessions this week, new
  partners, unread conversations and days to their exam. Skipped when there is nothing
  new. In the app and by email; push is off until you turn on **Also send it by push**.

When an exam someone asked for with Request it is added or declined, they also get a notice
in the app and by push, besides the email (only when you chose to tell them).

Each notice goes once per person and occasion. Their words are in Templates (group
Reminders or Updates) and the emails in Email templates.

People can turn off any reminder for themselves in their own settings.

## Announcements

An announcement is one short message to candidates, for example a new feature or planned
maintenance. It goes to every active candidate or only the ones you choose, now or at a time
you pick. Anyone with `notifications.view` can see the page and the history; writing,
scheduling and cancelling need `notifications.announce`.

1. Write a **Title** (up to 50 characters) and a **Message** (up to 120). These are the push
   limits, so nothing is cut on a lock screen. The counters under each field update as you
   type, and the **Preview** shows the push on a lock screen, the in-app row and the email.
2. Choose the channels. **In-app** is always on. Tick **Push notification** and **Email** to
   add them. Push can't be chosen while push isn't set up.
3. **Who gets it**: **Every active candidate**, or **Only some candidates**. With only some,
   add one or more home countries and one or more exams (from the catalogue; exams are the
   ones candidates chose when they signed up). A candidate matches any country you add and
   any exam you add; with both, they need one of each. Tick **Only candidates with a verified
   email** to leave out people who haven't confirmed their email address. The line under it
   counts the audience as you change it ("Reaches 312 candidates right now.").
4. **When**: **Send now**, or **Schedule for later** with a date and time in your own time
   zone (the page names it). The time must be at least 10 minutes from now and no more than
   30 days ahead.
5. **Review and send** (or **Review and schedule**) says in words who it goes to and how many
   people that is today ("Candidates preparing for Final FRCA in the United Kingdom: 312
   people"), when, and on which channels. **Send code** emails you a 6-digit code; enter it
   to send or schedule. Five wrong codes lock your account for 15 minutes, as with other
   confirmed actions.

Each person's notification settings and quiet hours apply to push and email; in-app always
arrives. Suspended, blocked and closed accounts get nothing.

**Who is in the audience.** The audience is fixed when sending starts: for **Send now** that
is when you confirm the code, for a scheduled one it is the moment it starts. People who
sign up or finish onboarding after that don't get it.

**The 10-minute rule.** Announcements start at least 10 minutes apart, across all
administrators, whether sent now or scheduled. If one has just gone out, **Review and send**
is off and the page says when the next can go; you can still schedule one. A scheduled time
within 10 minutes of another announcement is refused with the next free time. The rule is
checked when you write it, again when you confirm the code, and again when a scheduled one
starts (if another has just gone out, it waits until 10 minutes have passed).

**Scheduled announcements** show in the list as **Scheduled** with the time. **Cancel** stops
one until it starts (it asks first and is written to the audit log); after that it can't be
taken back. Scheduled ones can't be edited: cancel it and write it again. Sent, scheduled and
cancelled announcements are all written to the audit log with the audience.

**Scheduled and sent** lists each one, newest first: the words, who it went to, channels,
status (**Scheduled**, **Queued**, **Sending**, **Sent**, **Failed** or **Cancelled**), who
sent it and when, how many in-app notices were created, and how many push and email messages
were delivered, skipped or failed. Push and email numbers come from the delivery log, so they
cover the last 30 days.

In development with `NEXT_PUBLIC_AUTH_MOCK=true` the page runs on five sample announcements
(one scheduled, one cancelled, three sent), eight sample countries and exams with made-up
audience counts. Any 6-digit code works except `000000`, which is always incorrect, and
`NEXT_PUBLIC_MOCK_PUSH=off` shows the console as if push isn't set up.

## Live updates

When the dashboard is connected to the live updates gateway (`NEXT_PUBLIC_WS_URL`), the
Moderation badge in the sidebar changes as soon as a report comes in, and the delivery log
refreshes when a message fails. Without it, both refresh on their own every minute or so.
