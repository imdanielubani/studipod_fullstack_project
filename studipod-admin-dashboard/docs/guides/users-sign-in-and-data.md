# Users: sign-in, devices and data requests (administrator guide)

**Sidebar › Users › a candidate › Profile** shows what the candidate set up in the webapp's
Settings › Personal information, Password & security, Connected accounts and Download your
data. Reading needs `users.view`.

## Contact details

The mobile number from Personal information shows masked ("+234 ••• 4214"), like the email.
Show details (users.manage, a reason and the code emailed to you) reveals both for 10
minutes. "Not added" means they haven't given a number. It is never shown to other
candidates and StudiPod doesn't text it yet.

## Sign-in and devices card

| Row or action           | What it means                                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subtitle                | How many devices are signed in now.                                                                                                                                                                                                                         |
| Connected accounts      | Google or Apple accounts they can log in with, the email each reported (masked) and when it was connected.                                                                                                                                                  |
| Email change            | A new address waiting for the link sent to it (masked), and when the link expires. Their email only changes when they open it.                                                                                                                              |
| Sign out of all devices | Every device has to log in again; nothing else changes. Needs users.manage, a reason and the emailed code. Audited (`admin.users.signed_out_everywhere`) and listed in their Activity. Hidden for blocked or closed accounts and when nothing is signed in. |

Use it for a lost phone or a shared computer. If you think someone else has their password,
tell them to change it in Settings: signing out alone doesn't change the password.

## Data requests card

Each Download your data request, newest first: Preparing, Ready (with the date the link
stops working), Failed or Expired. Candidates can ask once a day; files are kept privately
for 7 days and then deleted. The dashboard never shows the file or its link.
