# Availability

`/availability` (sidebar › Study › Availability, and More on phones) is where a candidate
keeps their study days up to date after onboarding.

## What it holds

The page edits the same answer as the onboarding step "When are you available to study?"
(`exam-days`): specific dates, each with one part of the day and a time inside it.

- Morning starts at 09:00 – 12:00 and can be anything from 06:00 to 12:00.
- Afternoon starts at 13:00 – 17:00, within 12:00 to 18:00.
- Evening starts at 18:00 – 21:00, within 18:00 to 23:30.
- Times move in 30-minute steps and the end must be after the start.

Because it is one shared answer, a change here also shows in onboarding (for example
"Change your study days" on setup complete), and the other way round.

## Layout

- The page always reaches the bottom of the window, with Save changes at the bottom. From
  1024px it fits the window exactly (the shell's `data-fill-height`): the calendar and
  "Every week" in a 338px column on the left, and "Your study days" in a white panel on the
  right that fills the height and scrolls inside. The area keeps at least 360px, so a very
  short window scrolls the page instead. Below 1024px the page scrolls as usual.
- Title, then "The days you’re free to study for {exam}, and a time for each", and a summary:
  how many study days are ahead, "mostly mornings / afternoons / evenings" when one part
  leads, and the next day with its time.
- The onboarding calendar and the "Your study days" list, side by side from 1024px and
  stacked below that. Past dates can’t be picked.
- The timezone line from the list ("Times are in Europe/London (GMT+0).") with a link to
  Settings › Location.
- Save changes (off until something changes). With changes on screen: "You have changes
  that aren’t saved yet." and Discard changes, which puts back what is saved.

## Month and Week

A Month / Week switch sits above the calendar.

- **Month** (the default): the onboarding calendar beside the full list of days ahead.
- **Week**: Monday to Sunday for one week, each study day showing its part of the day and
  times, with "+ Add" on free days. Seven columns from 768px, one row per day on phones.
  Previous week and Next week move between weeks; weeks before this one can't be opened.
  The list below shows only that week's days, under "Study days this week".

## Repeating every week

Each day in the list has "Repeat every {weekday}". It opens a popup to copy that day's part
of the day and times to the same weekday:

- for 4, 8 or 12 weeks, counting the day itself, or
- until the end of the exam month (offered only when the exam month is known and ends at
  least a week later; chosen first when offered, otherwise 8 weeks).

It shows how many days it adds. Days that already have a study time keep theirs. Copies are
ordinary single days: each can be changed or removed on its own, and nothing is saved until
Save changes.

"Every week" sums up each run of three or more days on the same weekday with the same
times, one week apart ("Every Tuesday, evening 18:00–21:00 · 12 days, Tue 15 Dec 2026 to
Tue 2 Mar 2027"), with Remove to take the whole run off. It is worked out from the days, so
nothing extra is stored and the server and Find partners see only the days and their times.

## Rules

- Only today and later are listed. Earlier days stay saved as they were and are sent back
  unchanged when saving.
- Saving with an end before its start is refused and focus moves to that end time (in the
  week view, the week with that day opens first).
- Saving uses the existing `PUT /onboarding/steps/exam-days`. It is allowed after onboarding
  is finished, and an empty list is allowed (removes every day).
- After saving: the onboarding answers are replaced with the response, Find partners is
  refreshed (its "Match my schedule" filter reads these days), and a "Study days saved"
  toast appears.

## Where others see them

- **Profiles.** The profile popup's "I'm available to study" section shows the days and
  times still ahead, in the viewer's time zone with yours noted (see
  [Find partners](find-partners.md#im-available-to-study)). "Show my availability" off
  (Settings › Privacy) hides them: the section says so and shows no times.
- **Suggested times.** The Connect popup offers your own days and times still ahead to
  suggest with a request (up to three). The server refuses any that aren't in your
  availability when the request is sent.

## States

- Loading: a calendar-shaped skeleton.
- Couldn’t load: "We couldn’t load your study days" with Try again.
- Nothing saved (onboarding skipped): "No study days ahead" and the list’s "No study days
  yet".
- Couldn’t save: "We couldn’t save your study days", the changes stay on screen, Try again.

## Not connected yet

These still show sample text and do not read the study days: Settings › Privacy "When
you’re usually free", the "Fits your …" lines in Sessions › Requests, the times offered in
New session, Reschedule and Suggest a time, and the Calendar.
