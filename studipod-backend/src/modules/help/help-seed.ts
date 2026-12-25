// The help topics and articles StudiPod started with (the webapp's fixed Help content),
// added as published the first time the API starts. Generated once; edit in the admin
// dashboard (Support › Help centre) after that, not here.

export interface HelpSeedTopic {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
}

export interface HelpSeedArticle {
  readonly slug: string;
  readonly topic: string;
  readonly title: string;
  readonly summary: string;
  readonly body: string;
  readonly related: readonly string[];
  readonly isListed: boolean;
}

export const HELP_SEED_TOPICS: readonly HelpSeedTopic[] = [
  {
    key: 'getting-started',
    title: 'Getting started',
    description: 'Your profile, how matching works and choosing your profession.',
    icon: 'user',
  },
  {
    key: 'sessions',
    title: 'Sessions & bookings',
    description: 'Booking, rescheduling and cancelling study sessions.',
    icon: 'calendar',
  },
  {
    key: 'video',
    title: 'Video room',
    description: 'What to know about video sessions today.',
    icon: 'video',
  },
  {
    key: 'partners',
    title: 'Partners & safety',
    description: 'Finding partners, request limits and staying safe.',
    icon: 'search-user',
  },
  {
    key: 'billing',
    title: 'Plans & billing',
    description: 'Plans, payments and invoices.',
    icon: 'card',
  },
  {
    key: 'account',
    title: 'Account & privacy',
    description: 'Who can find you, and deleting your account.',
    icon: 'settings',
  },
  {
    key: 'messages',
    title: 'Messages',
    description: 'Chats, archiving and online status.',
    icon: 'message',
  },
  {
    key: 'exams',
    title: 'Exams',
    description: 'Finding and requesting exams, and exam categories.',
    icon: 'search',
  },
];

const md = (sections: readonly (readonly [string, string])[]): string =>
  sections.map(([title, body]) => `## ${title}\n\n${body}`).join('\n\n');

export const HELP_SEED_ARTICLES: readonly HelpSeedArticle[] = [
  {
    slug: 'set-up-profile',
    topic: 'getting-started',
    title: 'Set up your profile',
    summary: 'What partners see, and how to complete it…',
    body: md([
      [
        'What partners see',
        'Your full name, profession, educational level and exams. Your email is never shown.',
      ],
      [
        'Complete your profile',
        'Go to Settings → Profile. Adding a photo takes your profile to 100%, and partners are more likely to accept.',
      ],
    ]),
    related: ['how-matching-works', 'category-profession', 'change-visibility'],
    isListed: true,
  },
  {
    slug: 'how-matching-works',
    topic: 'getting-started',
    title: 'How matching works',
    summary: 'Why a candidate is suggested to you…',
    body: md([
      [
        'What we compare',
        'Matching starts with your exams. You see candidates preparing for an exam you share first, then candidates preparing for a related exam in the same category who chose to be found by everyone. It then compares your exam month, study days, subjects, weak areas and timezone. Your profession is shown on your profile but isn’t part of the match.',
      ],
      [
        'More than one exam',
        'During setup you choose your main exam. Add more in My exams, up to 1,000. Each candidate shows once, on the exam you have in common, and you can filter Find partners by any one of your exams.',
      ],
      [
        'Make your matches better',
        'Keep your study days and times up to date in Availability, and your usual session length in Settings → Profile.',
      ],
    ]),
    related: ['sort-filter', 'set-up-profile', 'custom-length'],
    isListed: true,
  },
  {
    slug: 'category-profession',
    topic: 'getting-started',
    title: 'Choose your category and profession',
    summary: 'Pick a category first, then your profession…',
    body: md([
      [
        'Pick a category first',
        'Choose Medical, Tech, Art, Law or Business & finance. The Profession list then shows jobs from that category only.',
      ],
      [
        'Changing category later',
        'Go to Settings → Profile. If you change category, your profession is cleared so you can choose one that fits.',
      ],
      [
        'Can’t find your profession?',
        'Search the list and choose “Request it”. We’ll email you when it’s added.',
      ],
    ]),
    related: ['set-up-profile', 'how-matching-works', 'exam-categories'],
    isListed: true,
  },
  {
    slug: 'cancel-reschedule',
    topic: 'sessions',
    title: 'Cancel or reschedule',
    summary: 'Change a booked session from Sessions…',
    body: md([
      [
        'From Sessions',
        'Open the session in Sessions and choose Reschedule or Cancel. Your partner is told straight away.',
      ],
      [
        'Times stay right',
        'Booked sessions keep their real time, even if you or your partner change timezone.',
      ],
    ]),
    related: ['late-cancellation', 'custom-length', 'video-pause'],
    isListed: true,
  },
  {
    slug: 'late-cancellation',
    topic: 'sessions',
    title: 'What counts as a late cancellation',
    summary: 'Cancelling close to the start time…',
    body: md([
      [
        'Close to the start',
        'Cancelling shortly before a session starts counts as late. Your partner may already be getting ready, so let them know in Messages.',
      ],
      [
        'Rather than cancelling',
        'Try Reschedule first. Your partner can accept a new time without losing the session.',
      ],
    ]),
    related: ['cancel-reschedule', 'video-pause', 'block-report'],
    isListed: true,
  },
  {
    slug: 'custom-length',
    topic: 'sessions',
    title: 'Set a custom session length',
    summary: 'Any length from 5 to 180 minutes…',
    body: md([
      [
        'Choose Custom',
        'Under Usual session length, choose Custom and enter any length from 5 to 180 minutes.',
      ],
      [
        'What it’s used for',
        'Your usual length helps us suggest partners who like to study for a similar time.',
      ],
      ['Change it later', 'Go to Settings → Profile → Usual session length and choose Change.'],
    ]),
    related: ['cancel-reschedule', 'category-profession', 'how-matching-works'],
    isListed: true,
  },
  {
    slug: 'video-pause',
    topic: 'video',
    title: 'Video sessions are not available yet',
    summary: 'Video rooms aren’t part of StudiPod yet…',
    body: md([
      [
        'Meeting your partner',
        'Video rooms aren’t part of StudiPod yet, so study sessions don’t run inside the app. Agree with your partner in Messages how you’ll meet, for example on a calling service you both use.',
      ],
      [
        'What still works',
        'You can still find partners, book and reschedule sessions, and message each other in StudiPod.',
      ],
      ['When this changes', 'We’ll update this article when video rooms are available.'],
    ]),
    related: ['free-vs-plus', 'fix-camera', 'check-video-minutes'],
    isListed: true,
  },
  {
    slug: 'fix-camera',
    topic: 'video',
    title: 'Camera and microphone',
    summary: 'StudiPod doesn’t use your camera yet…',
    body: md([
      [
        'Nothing to set up',
        'Video rooms aren’t available yet, so StudiPod doesn’t ask to use your camera or microphone.',
      ],
      [
        'Using another calling service?',
        'If you meet your partner on another service, check that service’s own help for camera and microphone problems.',
      ],
    ]),
    related: ['video-pause', 'check-video-minutes', 'cancel-reschedule'],
    isListed: true,
  },
  {
    slug: 'block-report',
    topic: 'partners',
    title: 'Block or report someone',
    summary: 'From their profile, a message or a session…',
    body: md([
      [
        'Block',
        'Choose Block on their profile, a message or a session. They can’t find you, message you or send you requests. They aren’t told who blocked them, or that anyone did. The StudiPod team is let know so they can check for problems.',
      ],
      [
        'Report',
        'Choose Report to send it straight to our safety team. If you also block them, the team gets one alert, not two. Unblocking someone later never removes your report.',
      ],
    ]),
    related: ['request-limits', 'change-visibility', 'online-dots'],
    isListed: true,
  },
  {
    slug: 'request-limits',
    topic: 'partners',
    title: 'Partner request limits',
    summary: 'How many requests you can send each week…',
    body: md([
      [
        'Each week',
        'Everyone can send up to 5 partner requests a week. The count resets each week.',
      ],
      ['Run out?', 'Wait for the count to reset, or message partners you already know.'],
    ]),
    related: ['free-vs-plus', 'sort-filter', 'block-report'],
    isListed: true,
  },
  {
    slug: 'sort-filter',
    topic: 'partners',
    title: 'Sort and filter partners',
    summary: 'Best match, online now and more…',
    body: md([
      [
        'Sort your results',
        'Use Sort to show Best match, Online now, Most sessions completed or Newest members first.',
      ],
      [
        'Filter',
        'Narrow results by exam, schedule, timezone, language and country. Active filters show above the list. Choose × to remove one.',
      ],
      [
        'What “Best match” means',
        'It weighs your shared exam and exam month, study days, subjects, weak areas and timezone against each candidate’s.',
      ],
    ]),
    related: ['how-matching-works', 'request-limits', 'online-dots'],
    isListed: true,
  },
  {
    slug: 'check-video-minutes',
    topic: 'billing',
    title: 'Video minutes',
    summary: 'There are no video minutes to track yet…',
    body: md([
      [
        'No minutes to count',
        'Video rooms aren’t available yet, so there are no video minutes to check, use up or reset.',
      ],
    ]),
    related: ['free-vs-plus', 'video-pause', 'get-invoice'],
    isListed: false,
  },
  {
    slug: 'free-vs-plus',
    topic: 'billing',
    title: 'Plans and pricing',
    summary: 'StudiPod is free to use for now…',
    body: md([
      [
        'Free for everyone',
        'Paid plans aren’t available yet, so everyone uses StudiPod for free. There’s nothing to pay and no card to add.',
      ],
      [
        'If that changes',
        'We’ll tell you in the app before anything changes, and update this article.',
      ],
    ]),
    related: ['check-video-minutes', 'get-invoice', 'request-limits'],
    isListed: true,
  },
  {
    slug: 'get-invoice',
    topic: 'billing',
    title: 'Invoices and receipts',
    summary: 'There’s nothing to pay yet…',
    body: md([
      [
        'No invoices yet',
        'StudiPod has no paid plans yet, so there are no payments, invoices or receipts.',
      ],
      [
        'Charged by someone else?',
        'If someone took a payment claiming to be StudiPod, contact support and tell us what happened.',
      ],
    ]),
    related: ['free-vs-plus', 'check-video-minutes', 'delete-account'],
    isListed: true,
  },
  {
    slug: 'change-visibility',
    topic: 'account',
    title: 'Change who can find you',
    summary: 'Candidates for your exam, everyone, or only people you invite…',
    body: md([
      [
        'Your choices',
        'In Settings → Privacy & visibility, choose Candidates preparing for my exam, Everyone on StudiPod, or Only people I invite.',
      ],
      [
        'Hidden but still inviting',
        'With Only people I invite you’re hidden from search, and you can still invite others.',
      ],
      [
        'Related exams',
        'With Everyone on StudiPod you can also be suggested to candidates preparing for a related exam in the same category. Candidates preparing for my exam keeps you to people on your own exams.',
      ],
    ]),
    related: ['online-dots', 'block-report', 'delete-account'],
    isListed: true,
  },
  {
    slug: 'delete-account',
    topic: 'account',
    title: 'Delete your account',
    summary: 'You have 30 days to change your mind…',
    body: md([
      [
        'What happens',
        'Your profile leaves search straight away and upcoming sessions are cancelled. Notes and history are deleted after 30 days.',
      ],
      [
        'Changed your mind?',
        'Log in within 30 days to keep your account. Cancelled sessions aren’t brought back.',
      ],
    ]),
    related: ['change-visibility', 'get-invoice', 'set-up-profile'],
    isListed: true,
  },
  {
    slug: 'archive-chats',
    topic: 'messages',
    title: 'Archive and unarchive chats',
    summary: 'Tidy your list without deleting anything…',
    body: md([
      [
        'Archive a chat',
        'Hover a conversation and choose Archive from its menu. On your phone, tap ⋯ in the chat. Groups can be archived from the group ⋯ menu.',
      ],
      ['Find archived chats', 'Open the Archived tab next to All, Unread and Groups.'],
      ['Unarchive', 'Open the chat and choose Unarchive. It moves back to All.'],
    ]),
    related: ['online-dots', 'block-report', 'change-visibility'],
    isListed: true,
  },
  {
    slug: 'online-dots',
    topic: 'messages',
    title: 'Online and offline dots',
    summary: 'Green when online, grey with “Last seen” when offline…',
    body: md([
      ['Green dot', 'The person is using StudiPod right now.'],
      [
        'Grey dot',
        'They’re offline. You’ll see when they were last seen, for example “Last seen 2h ago”.',
      ],
      [
        'Hide your status',
        'Turn off “When you’re online or last seen” in Settings → Privacy & visibility. You then won’t see other people’s status either.',
      ],
    ]),
    related: ['change-visibility', 'archive-chats', 'sort-filter'],
    isListed: true,
  },
  {
    slug: 'request-exam',
    topic: 'exams',
    title: 'Request an exam',
    summary: 'Can’t find your exam in the directory…',
    body: md([
      [
        'Can’t find your exam?',
        'Search the Exam directory. If it isn’t listed, choose “Request it” and tell us the exam name and country.',
      ],
      ['What happens next', 'We check every request and email you when the exam is added.'],
      [
        'In the meantime',
        'Partners are matched by exam, so you’ll see candidates for it as soon as it’s added. Until then you can still find partners on any other exam in My exams.',
      ],
    ]),
    related: ['exam-categories', 'how-matching-works', 'set-up-profile'],
    isListed: true,
  },
  {
    slug: 'exam-categories',
    topic: 'exams',
    title: 'Exam categories',
    summary: 'Exams are grouped like your profile category…',
    body: md([
      [
        'How exams are grouped',
        'Exams are grouped by category (Medical, Tech, Art, Law, and Business & finance), the same as the category in your profile.',
      ],
      [
        'Your category first',
        'The Exam directory shows exams from your category first. You can still browse the others.',
      ],
      ['Change your category', 'Go to Settings → Profile → Category.'],
    ]),
    related: ['request-exam', 'category-profession', 'set-up-profile'],
    isListed: true,
  },
];
