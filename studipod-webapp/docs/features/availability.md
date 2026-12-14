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
"Change your exam days" on setup complete), and the other way round.

## Layout

- Title, then "The days you’re free to study for {exam}, and a time for each", and a summary:
  how many study days are ahead, "mostly mornings / afternoons / evenings" when one part
  leads, and the next day with its time.
- The onboarding calendar and the "Your study days" list, side by side from 1024px and
  stacked below that. Past dates can’t be picked.
- The timezone line from the list ("Times are in Europe/London (GMT+0).") with a link to
  Settings › Location.
- Save changes (off until something changes). With changes on screen: "You have changes
  that aren’t saved yet." and Discard changes, which puts back what is saved.

## Rules

- Only today and later are listed. Earlier days stay saved as they were and are sent back
  unchanged when saving.
- Saving with an end before its start is refused and focus moves to that end time.
- Saving uses the existing `PUT /onboarding/steps/exam-days`. It is allowed after onboarding
  is finished, and an empty list is allowed (removes every day).
- After saving: the onboarding answers are replaced with the response, Find partners is
  refreshed (its "Match my schedule" filter reads these days), and a "Study days saved"
  toast appears.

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
