# Notifications: administrator guide

Notifications are the messages StudiPod sends to candidates: emails, push notifications to
phones and browsers, and in-app messages in the bell. In the admin dashboard they live under
**Sidebar › Notifications**, with four pages:

| Page               | Address                        | What it is for                                              |
| ------------------ | ------------------------------ | ----------------------------------------------------------- |
| **Templates**      | `/notifications`               | Every message, when it goes out, and whether it is on       |
| **Delivery log**   | `/notifications/delivery-log`  | What was sent today, what was skipped and what failed       |
| **Reminder rules** | `/notifications/reminders`     | When StudiPod reminds candidates about sessions and studies |
| **Announcements**  | `/notifications/announcements` | Send one message to every candidate, and see earlier ones   |

Push and in-app messages are edited on their own page (`/notifications/push/<key>` and
`/notifications/in-app/<key>`). Emails open the email editor under **Settings › Email
templates**, which also holds the email branding.

## Who can do what

| Permission               | Allows                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `notifications.view`     | Open all four pages, every message and the delivery details                            |
| `notifications.manage`   | Publish wording, turn messages off and on, send tests, send again and change the rules |
| `notifications.announce` | Send announcements to every candidate (with an emailed code)                           |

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

The groups are **Messages**, **Sessions**, **Partners**, **Reminders**, **Announcements** and
**Account**. **Partners** holds "Partner request" (someone asks to be their study partner)
and "Partner request accepted"; **Announcements** holds "Announcement", the message an
announcement is sent with. All three go by push, in-app and email (email templates
`candidate.partner-request`, `candidate.partner-accepted` and `candidate.announcement`). The
announcement wording uses the fields `{announcement title}` and `{announcement message}`,
filled in with what the administrator wrote.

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
told when the room is open, whether "Missed session" is sent, and whether session reminders
ignore each person's quiet hours. Saving shows the changes for review and asks for a reason.

**Inactivity**: come back reminders after a number of days without studying, and exam day
reminders. These save straight away. People who are suspended, blocked, or asked to be
deleted are never reminded; that can't be changed.

**Billing**: shown as it will work, but billing isn't live yet, so nothing there can change.

People can turn off any reminder for themselves in their own settings.

## Announcements

An announcement is one short message to every active candidate, for example a new feature or
planned maintenance. Anyone with `notifications.view` can see the page and the history;
writing and sending needs `notifications.announce`.

1. Write a **Title** (up to 50 characters) and a **Message** (up to 120). These are the push
   limits, so nothing is cut on a lock screen. The counters under each field update as you
   type, and the **Preview** shows the push on a lock screen, the in-app row and the email.
2. Choose the channels. **In-app** is always on. Tick **Push notification** and **Email** to
   add them. Push can't be chosen while push isn't set up.
3. The line under the form says how many candidates it goes to. Each person's notification
   settings and quiet hours apply to push and email; in-app always arrives. Suspended,
   blocked and closed accounts get nothing.
4. **Review and send** shows what will be sent, on which channels and to how many people.
   **Send code** emails you a 6-digit code; enter it to send. Five wrong codes lock your
   account for 15 minutes, as with other confirmed actions.

One announcement can go out every 10 minutes across all administrators; until then the
button is off and the page says when the next one can be sent. Once confirmed, it is queued
and goes out in the background; it can't be taken back.

**Sent announcements** lists each one, newest first: the words, channels, status (**Queued**,
**Sending**, **Sent** or **Failed**), who sent it and when, how many in-app notices were
created, and how many push and email messages were delivered, skipped or failed. Push and
email numbers come from the delivery log, so they cover the last 30 days.

In development with `NEXT_PUBLIC_AUTH_MOCK=true` the page runs on three sample announcements:
any 6-digit code works except `000000`, which is always incorrect, and
`NEXT_PUBLIC_MOCK_PUSH=off` shows the console as if push isn't set up.

## Live updates

When the dashboard is connected to the live updates gateway (`NEXT_PUBLIC_WS_URL`), the
Moderation badge in the sidebar changes as soon as a report comes in, and the delivery log
refreshes when a message fails. Without it, both refresh on their own every minute or so.
