# Matching: administrator guide

Matching controls **Find partners** in the candidate webapp: who candidates see in Discover,
how well two candidates match, and how connection requests work. In the admin dashboard it
lives under **Sidebar › Matching**, with two pages:

| Page              | Address              | What it is for                                         |
| ----------------- | -------------------- | ------------------------------------------------------ |
| **Configuration** | `/matching`          | The rules, and the Match checker for support questions |
| **Activity**      | `/matching/activity` | Whether matching is working, and the requests log      |

Each candidate's profile (**Users › a candidate › Matching**) also shows their own matching
details.

## Who can do what

| Permission        | Allows                                                                   |
| ----------------- | ------------------------------------------------------------------------ |
| `matching.view`   | Open both pages, use the Match checker, see the Matching tab on profiles |
| `matching.manage` | Save changes on Configuration. Marked sensitive: grant it sparingly      |

Without `matching.manage`, Configuration opens read only. Every saved change is recorded in
the audit log ("Changed the matching rules") with the fields that changed.

## How candidates see Find partners

Find partners has three tabs in the webapp:

- **Discover**: candidates preparing for the same exams, then candidates on related exams
  (see [Same exam and related exams](#same-exam-and-related-exams)). It opens with nothing
  filtered: everyone matching any of the candidate's exams ("All my exams"), each person
  once, scored on the exam they match best (the card says which). The candidate can then
  pick one exam, filter by schedule, timezone, language and country, and sort the list.
  Picking an exam X shows people on exam X first, then people on exams in the same
  category as X. Reset goes back to no filters. Matching is based on exams: profession
  and educational level never decide who is listed or how well two people match. They
  only appear on cards and profiles as who someone is, when that person chose to show
  them.
- **My partners**: people they're connected with. They can message, book a session,
  remove the connection, block or report.
- **Requests**: requests they received (accept or decline) and sent (withdraw).

Each card shows a match percentage and a rating (Excellent, Very good, Good or Fair).

A candidate chooses exactly one exam in onboarding and can add more in **My exams**, up to
1,000 in all. Accounts that saved two exams in onboarding before this change keep both.

## Same exam and related exams

Two candidates match in one of two ways:

- **Same exam** (exact match): they both prepare for the same exam.
- **Related exam** (category match): they prepare for different exams in the same category.
  The category is the exam's category in the Exam directory (its profession group), for
  example Primary FRCA and Final FRCA are both in Anaesthetics. An exam without a category
  only matches itself.

Anyone who shares at least one of a candidate's exams is listed, whichever of their exams it
is. The **primary exam** is the one chosen in onboarding (first in **My exams**, marked
"Primary exam" there). Candidates can't change which exam is primary.

A same exam always scores higher than a related one in the **Exam and format** factor:

| How they match                    | Same exam month | Different month |
| --------------------------------- | --------------- | --------------- |
| Same exam: the primary exam       | 100             | 90              |
| Same exam: another of their exams | 90              | 80              |
| Related exam                      | 50              | 35              |

Each extra exam they share adds 5, up to 100. For example, sharing the primary exam and two
more (different months) scores 90 + 5 + 5 = 100. When the primary exam is shared it is the
one the factor (and a request) names; otherwise the best scoring shared exam is. When two
people match both ways (they share one exam and have related ones too), the same exam is the
one that counts.

**Cards name every shared exam**: "Also preparing for Final FRCA and Primary FRCA", or
"Also preparing for Final FRCA, Primary FRCA and 2 more" beyond two.

**Order in Discover.** People on the same exam always come before people on related exams,
whatever the score or sort. With **Best match**: more shared exams first, then the primary
exam shared, then the score. With **Online now**, **Most sessions** or **Newest**: that sort
first, then the same exam order, then the score.

**Order in Recommended partners** (Home and the end of onboarding):

1. Same exam: more shared exams first, then the primary exam; within each, at or above the
   minimum score first, then by score
2. Related exam, at or above the minimum score
3. Related exam, below the minimum score

**Who fits.** Before the list is filtered, at most 500 people are read, in this order: same
exam before related, more shared exams, the primary exam, then the newest. Partners and
people who already sent the candidate a request are left out first, so they never take a
place.

**Privacy.** Someone appears to others as a related-exam match only if they chose
**Everyone on StudiPod** as their visibility. With **Candidates preparing for my exam**
(the default) they are shown only to people on their own exams. With **invite only** they
are shown to nobody.

## Configuration

Changes apply to every candidate within about 30 seconds of saving. Use **Discard changes**
to undo unsaved edits and **Reset to defaults** to load the original rules (you still need
to press **Save**).

### Match score

Every pair of candidates who share an exam, or have related exams in the same category,
gets a score from 0 to 99%. Sharing an exam or a related exam is what puts someone in the
list; the score then ranks them. It is built from five factors,
all about the exam and how they would study together, and you choose how much each one
counts. The five weights must add up to exactly 100%.

| Factor          | What it measures                                                           | Default |
| --------------- | -------------------------------------------------------------------------- | ------- |
| Exam and format | Same exam (or a related one), more in the same month                       | 25%     |
| Availability    | Study days and times of day they both picked in onboarding or Availability | 25%     |
| Subjects        | Subjects they are both studying for the shared exam                        | 20%     |
| Weak areas      | The other person is strong where this candidate is weak                    | 20%     |
| Timezone        | How close their local times are                                            | 10%     |

When a candidate hasn't shared something (for example no exam days or no timezone), that
factor counts as neutral rather than as a mismatch.

Profession used to be a sixth factor (10% by default). It was removed so that matching
depends on exams only, and its share went to Subjects and Weak areas. Rules saved before
that change still load: the profession weight is dropped and the other five are scaled so
they add up to 100% again. Rules that still had the old defaults (25, 25, 15, 15, 10 and
10%) load as the new defaults. Review the weights and press **Save** to store them in the
new form.

### Ratings and minimum

| Setting              | Meaning                                                                                      | Default |
| -------------------- | -------------------------------------------------------------------------------------------- | ------- |
| Excellent from       | Lowest score shown as "Excellent match"                                                      | 85%     |
| Very good from       | Lowest score shown as "Very good match"                                                      | 75%     |
| Good from            | Lowest score shown as "Good match"; below this is "Fair"                                     | 60%     |
| Minimum to recommend | Lowest score suggested on Home and at the end of onboarding. Discover lists lower scores too | 40%     |

The thresholds must go down in order (Excellent above Very good above Good), and the
minimum must be below Good.

The minimum never hides anyone from Discover: everyone preparing for the same exam (or a
related exam, when they are visible to everyone) is listed there, whatever their score. It only decides who is suggested under Recommended partners on
Home and after onboarding. Someone who filled in subjects and weak areas scores 0 on those
against someone who skipped them, so two real people on the same exam can score under 40.

### Discover

Discover always opens with no filters: the candidate chooses any filter themselves. (The
old "Discover defaults", which started candidates on a matched schedule, a timezone range
and their own country, were removed.)

| Setting                        | Meaning                                                          | Default |
| ------------------------------ | ---------------------------------------------------------------- | ------- |
| Near means within              | How many hours counts as "near" (1 to 6)                         | 2 hours |
| Cards per page                 | How many candidates load before "Show more" (6 to 24)            | 6       |
| Online now means active within | Minutes since last activity that still count as online (1 to 60) | 5       |
| Sort options offered           | Which sort orders candidates can pick. Best match is always on   | All     |

### Connection requests

| Setting                                  | Meaning                                                  | Default |
| ---------------------------------------- | -------------------------------------------------------- | ------- |
| Requests expire after                    | Days before an unanswered request expires (1 to 30)      | 7       |
| Longest note with a request              | Characters allowed in the optional note (50 to 1000)     | 300     |
| Requests a week (Free)                   | Requests a candidate can send each week (1 to 100)       | 5       |
| Allowance resets on                      | Day the weekly count starts again, at midnight UTC       | Monday  |
| Wait before asking again after a decline | Days before the same person can be asked again (0 to 90) | 30      |

Every request sent counts toward the weekly allowance, including ones later withdrawn.
Accepting requests and messaging partners don't count. Free is the only plan today, so the
limit applies to everyone.

### Who can appear (fixed)

These rules keep Discover safe and can't be changed:

- Only people preparing for the exam the candidate chose, or any of their exams under
  "All my exams", and people on related exams in the same category. Same exams come first.
- Visibility from onboarding is respected: people who chose **invite only** never appear,
  though they can still send requests. People who chose **Candidates preparing for my
  exam** appear only to people on their own exams, never as a related-exam match.
- If either person blocked the other, neither sees the other anywhere.
- Suspended, blocked and deactivated accounts never appear.
- Email must be verified and onboarding finished before anyone appears or can connect.
- People who are already partners leave Discover and show in My partners instead.

### Match checker

Use it to answer support questions like "why can't I find my colleague?".

1. Search for the **first candidate** and the **second candidate** by name or email.
2. Press **Check match**.
3. Read the result:
   - how they match: a **Same exam** badge with the exam they share, a **Related exam**
     badge with each person's exam and the category, or "No exam or related exam in common";
   - the score and rating, with each of the five factors (exam and format, availability,
     subjects, weak areas and timezone): its weight, score and contribution. For a related
     exam the exam factor reads, for example, "Related exam: Primary FRCA (Anaesthetics)",
     or "Related exam and month: Primary FRCA (Anaesthetics), Sep 2027" when they sit it in
     the same month. On a shared exam it names the exam the score is on and counts the
     others, for example "Same exam: Final FRCA, and 2 more shared exams", worded exactly as
     Find partners works it out;
   - **Exams**: every exam they share, in the first candidate's order, with a **Primary for
     Sarah Okafor** badge on each person's primary exam (the exam from their onboarding,
     first in their list; one exam can be primary for both). The score is on the first
     candidate's primary exam when they share it. Then the pairs of related exams in the same category (at
     most 50 pairs are listed), and each person's exams with the matched one marked and
     listed first. People can have up to 1,000 exams, so long lists show the first few with
     **Show all** (for example "Show all 37"). Very long lists open 50 at a time with
     **Show 50 more** and say how many are showing ("Showing 58 of 1,000"). **Show fewer**
     closes the list again;
   - whether the first sees the second in Discover, and the other way round, with the
     reasons when they don't.

Reasons you may see: "Onboarding isn't finished", "Email isn't verified", the account status,
"They chose invite only", "No exam or related exam in common", "Only shown to their own exam
(related exam, not shared)", "One of them blocked the other" and "Already partners". A low
score is never a reason: it only stops someone being recommended.

If you have unsaved changes on the page, the checker uses them, so you can preview a change
before saving it. Emails in the checker are masked.

## Activity

### Choosing the period

Use the tabs at the top:

| Tab          | Covers                                                | Chart    |
| ------------ | ----------------------------------------------------- | -------- |
| Today        | Midnight UTC to now                                   | By hour  |
| Last 7 days  | The last 7 whole days, including today                | By day   |
| Last 30 days | The last 30 whole days, including today (the default) | By day   |
| Last 90 days | The last 90 whole days, including today               | By day   |
| Custom range | The days you choose                                   | See note |

For **Custom range**, pick a **From** and **To** date and press **Apply**. Both days are
included, the end date can't be in the future, and a range can be up to 366 days. A range
of a single day is charted by hour. All days and times are UTC.

The period (and a custom range) stays in the page address, so you can bookmark or share a
view.

### What the page shows

- **Headline numbers**: requests sent (and still waiting), the share accepted (accepted
  out of everything answered or expired), the usual reply time (median), new partners and
  removed connections, how often the weekly limit was reached, and blocks and reports.
- **Requests each day** (or each hour): sent and accepted.
- **From Discover to a partner**: how many different candidates opened Discover, viewed a
  profile, sent a request and had a request accepted.
- **Accepted by match rating**: if better ratings aren't accepted more often, the weights
  probably need adjusting in Configuration.
- **Candidates per exam**: eligible candidates per exam and how many get no recommendations
  (nobody on the exam scores at the minimum for them). They still see everyone on their exam
  in Discover. Exams where many are unmatched are flagged; they need more candidates or a
  lower minimum. This section always shows today's picture, whatever the period.
- **Requests log**: every request with sender, recipient, exam, score, status and dates.
  Filter by status, exam or name, and use **Export CSV** to download the filtered list
  (up to 5,000 rows).

The note candidates send with a request is private and never shown to administrators.

## Matching tab on a candidate's profile

Open **Users**, choose a candidate and select **Matching** (needs `matching.view`). It shows,
read only:

- **Discover visibility**: who can find them, whether they show their profession,
  educational level and exam date, and their exams (long lists show the first few with
  **Show all**, then 50 at a time).
- **Requests this week**: how many of their weekly requests they've used and when the
  count resets.
- **Blocks and reports**: how many they've made and received. Reports are reviewed in
  Moderation.
- **Partners**: who they're connected with and since when.
- **Recent requests**: the latest 20, sent and received, with their status. Notes stay
  private.

## Common questions

**Two candidates on the same exam can't find each other.** Run the Match checker on the two
of them: it lists every reason one doesn't see the other (unverified email, unfinished
onboarding, an account that isn't active, invite only, a block, already partners, no exam or
related exam in common, or a related exam when the other person is only shown to their own
exam). Exams belong to one country, so the same exam name under two countries counts as
two exams. A pending request never hides anyone, and neither does the score. Filters a
candidate picks in Find partners can still hide people. The engineering team can also run a
fuller check from the backend with both email addresses.

**A candidate can't find someone.** Use the Match checker with both people; the reasons
tell you why.

**Someone on a related exam doesn't show up.** They are only shown as a related-exam match
if they chose **Everyone on StudiPod**. Check their visibility on their Matching tab, and
check that both exams have the same category in the Exam directory.

**A candidate says they can't send requests.** Check **Requests this week** on their
Matching tab. If they've reached the limit it resets on the day set under Connection
requests. They may also be waiting out the decline cooldown for that person.

**Few requests are accepted.** Look at **Accepted by match rating** on Activity. Raise the
minimum score, or move weight towards the factors that lead to accepted requests.

**An exam shows many unmatched candidates.** Too few people are preparing for it, or the
minimum score is too high for that exam's candidates. Lowering the minimum helps everyone,
so check the acceptance rates first.
