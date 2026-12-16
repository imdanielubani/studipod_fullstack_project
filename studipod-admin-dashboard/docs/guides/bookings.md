# Bookings: administrator guide

Bookings covers **Sessions** in the candidate webapp: study sessions candidates propose to each
other, the Practise now invitations that start straight away, and what happens when someone
cancels late or doesn't turn up. In the admin dashboard it lives under **Sidebar › Bookings**,
with three pages:

| Page                 | Address              | What it is for                                                   |
| -------------------- | -------------------- | ---------------------------------------------------------------- |
| **Sessions**         | `/bookings`          | How sessions are going, and every session with its full history  |
| **Problems**         | `/bookings/problems` | Disputed no-shows, and candidates who keep cancelling or missing |
| **Booking settings** | `/scheduling`        | The rules Sessions follows in the webapp                         |

Each session opens on its own page (`/bookings/<session id>`), and each candidate's profile
(**Users › a candidate › Sessions**) shows their record (including "Average rating 4.3 from
12 ratings" from partners, or "No ratings yet", and how much feedback they gave), any
restriction and their recent sessions.

Times on these pages are shown in UTC.

## Who can do what

| Permission        | Allows                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `bookings.view`   | Open all three pages, every session, and the Sessions tab on profiles                                                                    |
| `bookings.manage` | Cancel sessions, reverse no-shows, clear late cancellations, resolve disputes, restrict and lift restrictions, and save Booking settings |

Without `bookings.manage` every page opens read only. Every action asks for a note, and the
note is kept in the audit log and on the session's timeline.

## Privacy

Messages between candidates are private. When a candidate cancels, the other people in the
session can see the message they wrote; the admin dashboard only shows the reason they chose
(for example "Clashes with work"). The one message admins do read is a **dispute**, because
the candidate writes it to StudiPod.

**Session feedback** is the same: a comment someone leaves when they rate a session is private
to StudiPod. The partner never sees it; administrators with `bookings.view` do, on the
session's page.

## Sessions

The top of the page shows the chosen period (today, the last 7, 30 or 90 days, or a custom
range up to a year): sessions scheduled today, sessions completed, the share cancelled and the
share where someone didn't turn up, and a chart of what happened each day.

Below it, every session sits in one of four tabs:

| Tab             | Shows                                                                             |
| --------------- | --------------------------------------------------------------------------------- |
| **Upcoming**    | Confirmed sessions that haven't started                                           |
| **Requests**    | Sessions waiting for an answer, and confirmed ones where a new time was suggested |
| **In progress** | Confirmed sessions happening now                                                  |
| **History**     | Sessions that are over: completed, cancelled, declined, expired or a no-show      |

Search by a candidate's name or email, or use **Filters** for status, who can join, type
(Booked or Practise now), exam, subject, length and dates.

### A session's page

Shows the overview, everyone in it and how they answered, every new time suggested, and a
timeline of everything that happened. From here, with `bookings.manage`, you can:

- **Cancel session**: for sessions that are waiting for an answer or confirmed and haven't
  ended. It shows as cancelled by StudiPod and gives nobody a strike. It can't be undone.
- **Reverse no-show**: when someone was marked as a no-show unfairly. Their strike is removed.
- **Clear late cancellation**: when a late cancellation had a good reason (an emergency, a
  clinical shift that overran). Their strike is removed.

### Feedback

Completed sessions (and any session someone rated) have a **Feedback** card. 15 minutes after
a session ends, each person who took part is asked to rate it ("Rate your session"; turn it
off in Notifications › Reminder rules › Session). For each person who answered it shows:

- their rating, from 1 to 5 stars ("4 of 5")
- the tags they chose: Well prepared, Clear explanations, Good questions, Encouraging,
  Focused or On time, and Started late, Went off topic, Unprepared or Connection problems
- whether they would study with the same people again, when they said
- their comment, exactly as written (private to StudiPod)
- **Reported a problem** when they also sent a report from the feedback screen. With
  `moderation.view`, **Open Moderation** goes to the queue, where the report says it came from
  "Session feedback".

A completed session nobody has rated yet says "No feedback yet". Feedback is read only here.

## Strikes, disputes and restrictions

A **strike** is a late cancellation or a no-show that wasn't cleared or reversed. Strikes count
over a rolling window (30 days by default).

- A cancellation is **late** when it happens within the late cancellation time before the
  start (2 hours by default).
- Once a session has started, anyone who has joined can mark someone who hasn't as a
  **no-show**, after the no-show time (10 minutes by default).

A candidate marked as a no-show can **dispute** it with a message to StudiPod. Open disputes
wait in **Problems › Disputes**. Read the message and the session's timeline, then:

- **Keep no-show**: the strike stays.
- **Reverse no-show**: the strike is removed and their record corrected.

Either way, write a note saying why. Resolved disputes stay listed with the note.

**Problems › Reliability** lists candidates who reached the flag threshold (3 strikes by
default) and anyone restricted. **Restrict** stops a candidate proposing new sessions
for 1 to 90 days (sessions already confirmed carry on). **Lift restriction** ends it early;
their strikes stay on their record.

## Booking settings

| Setting                     | What it does                                                                      | Default            | Allowed               |
| --------------------------- | --------------------------------------------------------------------------------- | ------------------ | --------------------- |
| Requests expire after       | How long a request waits for an answer (or until the start, if sooner)            | 7 days             | 1 to 30 days          |
| Lengths offered             | The lengths New session offers                                                    | 30, 45, 60, 90 min | 1 to 6, each 5 to 180 |
| Allow a custom length       | Lets candidates type their own length between a shortest and longest              | On, 5 to 180 min   | 5 to 240 min          |
| Who can join                | Private (always on), My group and Open                                            | All on             |                       |
| Most people in a session    | For each kind, organiser included                                                 | 10, 50, 50         | 2 to 100              |
| Late cancellation within    | Cancelling this close to the start is late and counts as a strike. 0 turns it off | 2 hours            | 0 to 48 hours         |
| Join opens                  | How early the room opens before the start                                         | 10 minutes         | 0 to 60 minutes       |
| No-show can be marked       | How long after the start someone can be marked as a no-show                       | 10 minutes         | 1 to 60 minutes       |
| Practise now invites last   | How long a Practise now invitation waits for an answer                            | 120 seconds        | 30 to 600 seconds     |
| Sessions a week (Free)      | How many sessions a candidate can propose in 7 days, Practise now included        | 10                 | 1 to 100              |
| Count strikes over the last | The rolling window for strikes                                                    | 30 days            | 7 to 90 days          |
| Flag a candidate at         | Strikes in the window that put a candidate in Problems › Reliability              | 3                  | 1 to 20               |
| Suggested restriction       | The length filled in when you restrict someone                                    | 14 days            | 1 to 90 days          |

Changes apply to new requests and actions from the moment you save. **Reset to defaults**
fills the form with the defaults; nothing changes until you save. Leaving the page with
unsaved changes asks you first.
