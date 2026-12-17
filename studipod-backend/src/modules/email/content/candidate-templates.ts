import {
  button,
  common,
  frame,
  line,
  notice,
  paragraphs,
  text,
  variable,
  type TemplateDefinition,
} from './template-definition';

// Emails to candidates (webapp users). Defaults keep the wording the emails had
// before they became editable.

const REASON = 'You are receiving this email because you have a StudiPod account.';
const REQUEST_REASON =
  'You are receiving this email because you asked StudiPod to add something to its lists.';
const SUPPORT_LINE = 'If you have questions, reply to this email or contact StudiPod support.';
const SAMPLE_LINK = 'https://app.studipod.com/login';

const firstName = variable('firstName', 'First name', 'Chiamaka');
const closing = () => text('closing', 'Closing line', SUPPORT_LINE);

const code = variable('code', 'Verification code', '482913');
const hours = variable('hours', 'Hours the code lasts', '24');
const VERIFY_LINK = 'https://app.studipod.com/verify-email';
const codeNote = (lasts: string) =>
  `${lasts}. If it runs out, ask for a new one on the Verify email screen. StudiPod will never ask you for it by phone or chat.`;

const verifyEmail: TemplateDefinition = {
  key: 'candidate.verify-email',
  audience: 'candidate',
  group: 'Sign-up and sign-in',
  name: 'Verify email',
  description: 'Sent when someone signs up with email, and when they ask for a new code.',
  variables: [firstName, code, hours],
  fields: [
    common.subject('{{code}} is your StudiPod verification code'),
    common.preview('Your StudiPod verification code is {{code}}. It lasts {{hours}} hours.'),
    common.eyebrow('Welcome to StudiPod'),
    common.heading('Verify your email'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'Thanks for signing up. Enter this code in StudiPod to verify your email address.',
    ),
    line('buttonLabel', 'Button', 'Verify my email', { hint: 'Opens the Verify email screen.' }),
    text('note', 'Note under the code', codeNote('This code lasts {{hours}} hours')),
    line('noticeTitle', 'Warning title', 'Didn’t create an account?'),
    text('noticeText', 'Warning', 'You can ignore this email.'),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', code: '482913', hours: '24', link: VERIFY_LINK },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      { type: 'code', code: d.code ?? '' },
      ...button(c.buttonLabel ?? '', d.link),
      ...paragraphs(c.note ?? '', 'note'),
      ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
    ],
  }),
};

/** The verification reminders: `which` is "first" (about a day after sign-up) or "final". */
const verifyEmailReminder: TemplateDefinition = {
  key: 'candidate.verify-email-reminder',
  audience: 'candidate',
  group: 'Sign-up and sign-in',
  name: 'Verify email reminder',
  description:
    'Sent to people who signed up with email and haven’t verified it: about 24 hours after sign-up, and a final time about 3 days after. Each reminder has a new code.',
  variables: [firstName, code, hours],
  fields: [
    line('subjectFirst', 'Subject of the first reminder', 'Verify your StudiPod email: {{code}}', {
      required: true,
    }),
    line(
      'subjectFinal',
      'Subject of the final reminder',
      'Last reminder to verify your StudiPod email: {{code}}',
      { required: true },
    ),
    common.preview('Your new StudiPod verification code is {{code}}. It lasts {{hours}} hours.'),
    common.eyebrow('Reminder'),
    common.heading('Verify your email'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'You signed up for StudiPod but haven’t verified your email address yet. Enter this new code in StudiPod to verify it.',
    ),
    line('buttonLabel', 'Button', 'Verify my email', { hint: 'Opens the Verify email screen.' }),
    text(
      'note',
      'Note under the code',
      codeNote('This code lasts {{hours}} hours and replaces any code we sent before'),
    ),
    text(
      'finalNote',
      'Line in the final reminder',
      'This is the last reminder we’ll send about verifying your email.',
    ),
    line('noticeTitle', 'Warning title', 'Didn’t create an account?'),
    text('noticeText', 'Warning', 'You can ignore this email.'),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', code: '482913', hours: '24', link: VERIFY_LINK, which: 'first' },
  build: (c, d) => {
    const final = d.which === 'final';
    return {
      ...frame(c),
      subject: (final ? c.subjectFinal : c.subjectFirst) ?? '',
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs(c.intro ?? ''),
        { type: 'code', code: d.code ?? '' },
        ...button(c.buttonLabel ?? '', d.link),
        ...paragraphs(c.note ?? '', 'note'),
        ...(final ? paragraphs(c.finalNote ?? '', 'note') : []),
        ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
      ],
    };
  },
};

/** Sent once, when the email is first verified; `setUp` is "unfinished" or "finished". */
const accountVerified: TemplateDefinition = {
  key: 'candidate.account-verified',
  audience: 'candidate',
  group: 'Sign-up and sign-in',
  name: 'Email verified',
  description:
    'Sent once, the first time a candidate’s email is verified: after they enter the code, or when they sign in with Google or Apple.',
  variables: [firstName, variable('email', 'Email address', 'chiamaka.okafor@example.com')],
  fields: [
    common.subject('Your StudiPod email is verified'),
    common.preview('Your email address is verified. Here’s what to do next.'),
    common.eyebrow('Welcome to StudiPod'),
    common.heading('Your email is verified'),
    common.greeting(),
    text('intro', 'Message', 'Good news: {{email}} is now verified on your StudiPod account.', {
      required: true,
    }),
    text(
      'nextSetUp',
      'Next step while set-up isn’t finished',
      'Next, finish setting up your profile. It takes a few minutes and helps StudiPod suggest study partners for your exams.',
    ),
    line('buttonSetUp', 'Button while set-up isn’t finished', 'Finish setting up', {
      hint: 'Opens profile set-up.',
    }),
    text(
      'nextReady',
      'Next step when set-up is finished',
      'You’re all set. Find study partners, book sessions and keep track of your exams.',
    ),
    line('buttonReady', 'Button when set-up is finished', 'Go to StudiPod', {
      hint: 'Opens Home.',
    }),
    closing(),
    common.reason(REASON),
  ],
  sample: {
    firstName: 'Chiamaka',
    email: 'chiamaka.okafor@example.com',
    setUp: 'unfinished',
    link: 'https://app.studipod.com/onboarding',
  },
  build: (c, d) => {
    const ready = d.setUp === 'finished';
    return {
      ...frame(c),
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs(c.intro ?? ''),
        ...paragraphs((ready ? c.nextReady : c.nextSetUp) ?? ''),
        ...button((ready ? c.buttonReady : c.buttonSetUp) ?? '', d.link),
        ...paragraphs(c.closing ?? ''),
      ],
    };
  },
};

const passwordReset: TemplateDefinition = {
  key: 'candidate.password-reset',
  audience: 'candidate',
  group: 'Sign-up and sign-in',
  name: 'Reset password',
  description: 'Sent when someone asks to reset their password on the log in screen.',
  variables: [firstName, variable('validFor', 'How long the link lasts', '10 minutes')],
  fields: [
    common.subject('Reset your StudiPod password'),
    common.preview('We received a request to reset your StudiPod password.'),
    common.eyebrow('Security'),
    common.heading('Reset your password'),
    common.greeting(),
    text('intro', 'Message', 'We received a request to reset your StudiPod password.'),
    line('buttonLabel', 'Button', 'Reset password', { required: true }),
    text('note', 'Note', 'This link works once and expires in {{validFor}}.'),
    text(
      'ignore',
      'If it wasn’t them',
      'If you didn’t ask for this, you can ignore this email: your password won’t change.',
    ),
    common.reason(REASON),
  ],
  sample: {
    firstName: 'Chiamaka',
    validFor: '10 minutes',
    link: 'https://app.studipod.com/reset-password?token=sample',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      ...button(c.buttonLabel ?? '', d.link),
      ...paragraphs(c.note ?? '', 'note'),
      ...paragraphs(c.ignore ?? '', 'note'),
    ],
  }),
};

const passwordChanged: TemplateDefinition = {
  key: 'candidate.password-changed',
  audience: 'candidate',
  group: 'Sign-up and sign-in',
  name: 'Password changed',
  description: 'Sent after a password is reset or changed in Settings.',
  variables: [firstName, variable('when', 'Date and time', '1 Dec 2026, 10:15 AM UTC')],
  fields: [
    common.subject('Your StudiPod password was changed'),
    common.preview('Your StudiPod password was changed on {{when}}.'),
    common.eyebrow('Security'),
    common.heading('Your password was changed'),
    common.greeting(),
    text('intro', 'Message', 'Your StudiPod password was changed on {{when}}.'),
    text(
      'loggedOutEverywhere',
      'When every device was logged out',
      'You have been logged out on every device.',
    ),
    text(
      'stayedLoggedIn',
      'When devices stay logged in',
      'Devices that were logged in stay logged in.',
    ),
    text(
      'loggedOutOthers',
      'When it was changed in Settings',
      'You stay logged in on the device you used. Every other device has been logged out.',
    ),
    line('noticeTitle', 'Warning title', 'Wasn’t you?'),
    text(
      'noticeText',
      'Warning',
      'If you didn’t do this, reset your password straight away and contact StudiPod support.',
    ),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', when: '1 Dec 2026, 10:15 AM UTC', scope: 'everywhere' },
  build: (c, d) => {
    const scope =
      d.scope === 'everywhere'
        ? c.loggedOutEverywhere
        : d.scope === 'others'
          ? c.loggedOutOthers
          : c.stayedLoggedIn;
    return {
      ...frame(c),
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs([c.intro, scope].filter(Boolean).join(' ')),
        ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
      ],
    };
  },
};

/** Account emails: a heading, a message, maybe a quote or button, and the closing line. */
export function accountEmail(definition: {
  key: string;
  name: string;
  description: string;
  variables?: TemplateDefinition['variables'];
  subject: string;
  heading: string;
  body: string;
  buttonLabel?: string;
  quote?: boolean;
  sample?: Record<string, string>;
  group?: TemplateDefinition['group'];
  eyebrow?: string;
  reason?: string;
}): TemplateDefinition {
  const fields = [
    common.subject(definition.subject),
    common.preview(definition.body.split('\n\n')[0] ?? ''),
    common.eyebrow(definition.eyebrow ?? 'Your account'),
    common.heading(definition.heading),
    common.greeting(),
    text('body', 'Message', definition.body, { required: true }),
    ...(definition.buttonLabel ? [line('buttonLabel', 'Button', definition.buttonLabel)] : []),
    closing(),
    common.reason(definition.reason ?? REASON),
  ];
  return {
    key: definition.key,
    audience: 'candidate',
    group: definition.group ?? 'Your account',
    name: definition.name,
    description: definition.description,
    variables: [firstName, ...(definition.variables ?? [])],
    fields,
    sample: { firstName: 'Chiamaka', ...(definition.sample ?? {}) },
    build: (c, d) => ({
      ...frame(c),
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs(c.body ?? ''),
        ...(definition.quote && d.message ? [{ type: 'quote' as const, text: d.message }] : []),
        ...(definition.buttonLabel ? button(c.buttonLabel ?? '', d.link) : []),
        ...paragraphs(c.closing ?? ''),
      ],
    }),
  };
}

const deactivationRequested = accountEmail({
  key: 'candidate.deactivation-requested',
  name: 'Delete request received',
  description: 'Sent when a candidate asks StudiPod to delete their account.',
  variables: [variable('answerBy', 'Answer by date', '22 December 2026')],
  subject: 'We got your request to delete your StudiPod account',
  heading: 'We got your request',
  body: 'We’ll answer by {{answerBy}}. Until then your account works as usual.\n\nChanged your mind? Cancel the request in Settings › Delete account.',
  sample: { answerBy: '22 December 2026' },
});

const deactivationDeclined = accountEmail({
  key: 'candidate.deactivation-declined',
  name: 'Delete request declined',
  description:
    'Sent when an administrator declines a request to delete an account. Their message is quoted.',
  subject: 'About your request to delete your StudiPod account',
  heading: 'Your account stays open',
  body: 'We looked at your request to delete your account and can’t do it yet. Here’s why:',
  quote: true,
  sample: {
    message: 'You still have a support ticket open. We’ll close it first, then you can ask again.',
  },
});

const accountClosed = accountEmail({
  key: 'candidate.account-closed',
  name: 'Account closed',
  description: 'Sent when an administrator approves a request to delete an account.',
  variables: [variable('eraseOn', 'Erase date', '21 January 2027')],
  subject: 'Your StudiPod account is closed',
  heading: 'Your account is closed',
  body: 'As you asked, we closed your StudiPod account and signed you out everywhere.\n\nYour profile, messages and activity are erased on {{eraseOn}}. To keep your account, log in before then.',
  buttonLabel: 'Keep my account',
  sample: { eraseOn: '21 January 2027', link: SAMPLE_LINK },
});

const accountReopened = accountEmail({
  key: 'candidate.account-reopened',
  name: 'Account open again',
  description: 'Sent when someone logs in to a closed account before it is erased.',
  subject: 'Your StudiPod account is open again',
  heading: 'Welcome back',
  body: 'You logged in, so your account is open again and won’t be erased.',
});

const accountReactivated = accountEmail({
  key: 'candidate.account-reactivated',
  name: 'Account active again',
  description: 'Sent when an administrator lifts a suspension.',
  subject: 'Your StudiPod account is active again',
  heading: 'Your account is active again',
  body: 'Our team reviewed your account and lifted the suspension. You can log in again.',
  buttonLabel: 'Log in',
  sample: { link: SAMPLE_LINK },
});

const accountBlocked = accountEmail({
  key: 'candidate.account-blocked',
  name: 'Account blocked',
  description: 'Sent when an administrator blocks an account.',
  subject: 'Your StudiPod account is blocked',
  heading: 'Your account is blocked',
  body: 'Our team blocked your StudiPod account because it broke our community rules. You’ve been signed out and can’t log in.',
});

const accountUnblocked = accountEmail({
  key: 'candidate.account-unblocked',
  name: 'Account unblocked',
  description: 'Sent when an administrator lifts a block.',
  subject: 'Your StudiPod account is unblocked',
  heading: 'Your account is unblocked',
  body: 'Our team reviewed your account and lifted the block. You can log in again.',
  buttonLabel: 'Log in',
  sample: { link: SAMPLE_LINK },
});

/** "Request it" answers: added as new, or matched to something already listed. */
function requestAnswered(kind: 'added' | 'matched'): TemplateDefinition {
  const found =
    kind === 'added'
      ? 'You asked us to add “{{asked}}”. {{added}} is now in StudiPod'
      : 'You asked us to add “{{asked}}”. It’s already in StudiPod as {{added}}';
  return {
    key: `candidate.request-${kind}`,
    audience: 'candidate',
    group: 'Catalogue requests',
    name: kind === 'added' ? 'Request added' : 'Request matched',
    description:
      kind === 'added'
        ? 'Sent when an exam or profession a candidate asked for is added to StudiPod.'
        : 'Sent when something a candidate asked for was already in StudiPod under another name.',
    variables: [
      firstName,
      variable('asked', 'What they asked for', kind === 'added' ? 'PLAB 1' : 'Plab one'),
      variable('added', 'What is in StudiPod', 'PLAB 1'),
      variable('where', 'Where it was added', 'your exams'),
    ],
    fields: [
      line(
        'subjectOnProfile',
        'Subject when it’s on their profile',
        '{{added}} is on your StudiPod profile',
        {
          required: true,
        },
      ),
      line(
        'subjectToChoose',
        'Subject when they choose it themselves',
        '{{added}} is now on StudiPod',
        {
          required: true,
        },
      ),
      common.eyebrow('Your request'),
      common.heading(kind === 'added' ? 'Your request was added' : 'We found it for you'),
      common.greeting(),
      text(
        'introOnProfile',
        'Message when it’s on their profile',
        `${found}, and we’ve added it to {{where}}.`,
        {
          required: true,
          hint: 'Also the inbox preview.',
        },
      ),
      text(
        'introToChoose',
        'Message when they choose it themselves',
        `${found}. You can choose it in Settings.`,
        {
          required: true,
          hint: 'Also the inbox preview.',
        },
      ),
      line('buttonLabel', 'Button', 'Open StudiPod'),
      text(
        'noteOnProfile',
        'Note when it’s on their profile',
        'You can change it at any time in Settings.',
      ),
      text(
        'noteToChoose',
        'Note when they choose it themselves',
        'Thanks for helping us improve StudiPod.',
      ),
      common.reason(REQUEST_REASON),
    ],
    sample: {
      firstName: 'Chiamaka',
      asked: kind === 'added' ? 'PLAB 1' : 'Plab one',
      added: 'PLAB 1',
      where: 'your exams',
      link: 'https://app.studipod.com/settings/exams',
      onProfile: 'yes',
    },
    build: (c, d) => {
      const onProfile = d.onProfile === 'yes';
      const intro = (onProfile ? c.introOnProfile : c.introToChoose) ?? '';
      return {
        ...frame(c),
        subject: (onProfile ? c.subjectOnProfile : c.subjectToChoose) ?? '',
        preview: intro,
        blocks: [
          ...paragraphs(c.greeting ?? ''),
          ...paragraphs(intro),
          ...button(c.buttonLabel ?? '', d.link),
          ...paragraphs((onProfile ? c.noteOnProfile : c.noteToChoose) ?? '', 'note'),
        ],
      };
    },
  };
}

const requestDeclined: TemplateDefinition = {
  key: 'candidate.request-declined',
  audience: 'candidate',
  group: 'Catalogue requests',
  name: 'Request declined',
  description: 'Sent when an administrator decides not to add something a candidate asked for.',
  variables: [
    firstName,
    variable('asked', 'What they asked for', 'Basket weaving finals'),
    variable('reason', 'Reason', 'It isn’t an exam StudiPod supports.'),
  ],
  fields: [
    common.subject('About your request: {{asked}}'),
    common.preview('Thanks for asking us to add “{{asked}}”. We’re not adding it for now.'),
    common.eyebrow('Your request'),
    common.heading('About your request'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'Thanks for asking us to add “{{asked}}”. We’re not adding it for now. {{reason}}',
      {
        required: true,
      },
    ),
    text('note', 'Note', 'You can keep using StudiPod with the options that are listed.'),
    common.reason(REQUEST_REASON),
  ],
  sample: {
    firstName: 'Chiamaka',
    asked: 'Basket weaving finals',
    reason: 'It isn’t an exam StudiPod supports.',
    message: 'We focus on professional exams for now.',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      ...(d.message ? [{ type: 'quote' as const, text: d.message }] : []),
      ...paragraphs(c.note ?? '', 'note'),
    ],
  }),
};

// Moderation: what the person reported is told, and what reporters are told. The person
// never sees the administrator's note or name, only the outcome and its reason.

const SAMPLE_STANDING_LINK = 'https://app.studipod.com/settings/account-standing';
const SAMPLE_APPEAL_LINK = 'https://app.studipod.com/appeal?token=sample';
const reasonLabel = variable('reasonLabel', 'Reason', 'harassment');
const appealByDate = variable('appealBy', 'Appeal by date', '26 December 2026');

const moderationEmail = (definition: Parameters<typeof accountEmail>[0]) =>
  accountEmail({ ...definition, group: 'Safety and moderation', eyebrow: 'Community rules' });

const moderationWarning = moderationEmail({
  key: 'candidate.moderation-warning',
  name: 'Warning',
  description: 'Sent when Moderation warns a candidate after a report.',
  variables: [reasonLabel, appealByDate],
  subject: 'A warning about your StudiPod account',
  heading: 'You’ve received a warning',
  body: 'We reviewed a report about your account and found it broke our community rules ({{reasonLabel}}). This is a warning. Nothing else changes.\n\nThink we got this wrong? You can appeal in Settings › Account standing until {{appealBy}}.',
  buttonLabel: 'View account standing',
  sample: { reasonLabel: 'harassment', appealBy: '26 December 2026', link: SAMPLE_STANDING_LINK },
});

const moderationRestricted = moderationEmail({
  key: 'candidate.moderation-restricted',
  name: 'Messaging restricted',
  description: 'Sent when Moderation stops a candidate sending messages for a time.',
  variables: [reasonLabel, variable('until', 'Until', '19 December 2026'), appealByDate],
  subject: 'You can’t send messages on StudiPod for now',
  heading: 'Messaging is paused on your account',
  body: 'We reviewed a report about your account and found it broke our community rules ({{reasonLabel}}). You can’t send private messages until {{until}}.\n\nYou can still read your messages and join the sessions you booked.\n\nThink we got this wrong? You can appeal in Settings › Account standing until {{appealBy}}.',
  buttonLabel: 'View account standing',
  sample: {
    reasonLabel: 'harassment',
    until: '19 December 2026',
    appealBy: '26 December 2026',
    link: SAMPLE_STANDING_LINK,
  },
});

const moderationSuspended = moderationEmail({
  key: 'candidate.moderation-suspended',
  name: 'Account suspended',
  description:
    'Sent when Moderation suspends an account. The button opens a one-time appeal page that works without logging in.',
  variables: [reasonLabel, appealByDate],
  subject: 'Your StudiPod account is suspended',
  heading: 'Your account is suspended',
  body: 'We reviewed a report about your account and found it broke our community rules ({{reasonLabel}}). Your account is suspended: you’ve been signed out and can’t log in until our team reactivates it.\n\nThink we got this wrong? You can appeal until {{appealBy}}.',
  buttonLabel: 'Appeal this decision',
  sample: { reasonLabel: 'harassment', appealBy: '26 December 2026', link: SAMPLE_APPEAL_LINK },
});

const moderationBlocked = moderationEmail({
  key: 'candidate.moderation-blocked',
  name: 'Account blocked after a report',
  description:
    'Sent when Moderation blocks an account. The button opens a one-time appeal page that works without logging in.',
  variables: [reasonLabel, appealByDate],
  subject: 'Your StudiPod account is blocked',
  heading: 'Your account is blocked',
  body: 'We reviewed a report about your account and found serious or repeated harm ({{reasonLabel}}). Your account is blocked: you’ve been signed out and can’t log in.\n\nThink we got this wrong? You can appeal until {{appealBy}}.',
  buttonLabel: 'Appeal this decision',
  sample: { reasonLabel: 'harassment', appealBy: '26 December 2026', link: SAMPLE_APPEAL_LINK },
});

const reportReviewed = moderationEmail({
  key: 'candidate.report-reviewed',
  name: 'Report reviewed',
  description: 'Sent to everyone who reported someone when Moderation closes the case.',
  variables: [
    variable('outcome', 'What we found', 'We found it broke our community rules and took action.'),
  ],
  subject: 'We reviewed your report',
  heading: 'We reviewed your report',
  body: 'Thanks for telling us. {{outcome}}\n\nThe person you reported is never told who reported them.',
  sample: { outcome: 'We found it broke our community rules and took action.' },
});

const appealAnswered = moderationEmail({
  key: 'candidate.appeal-answered',
  name: 'Appeal answered',
  description: 'Sent when another member of the team answers a candidate’s appeal.',
  variables: [variable('outcome', 'The answer', 'We looked again and changed our decision.')],
  subject: 'We answered your appeal',
  heading: 'We answered your appeal',
  body: 'Someone who wasn’t part of the first decision reviewed your appeal. {{outcome}}',
  sample: { outcome: 'We looked again and changed our decision.' },
});

export const CANDIDATE_TEMPLATES: readonly TemplateDefinition[] = [
  verifyEmail,
  verifyEmailReminder,
  accountVerified,
  passwordReset,
  passwordChanged,
  deactivationRequested,
  deactivationDeclined,
  accountClosed,
  accountReopened,
  accountReactivated,
  accountBlocked,
  accountUnblocked,
  requestAnswered('added'),
  requestAnswered('matched'),
  requestDeclined,
  moderationWarning,
  moderationRestricted,
  moderationSuspended,
  moderationBlocked,
  reportReviewed,
  appealAnswered,
];
