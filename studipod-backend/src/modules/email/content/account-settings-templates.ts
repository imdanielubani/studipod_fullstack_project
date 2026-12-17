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

// Emails from the webapp's Settings: changing the email, connecting Google or Apple, and
// Download your data. Short and friendly; links and dates always come from the code.

const REASON = 'You are receiving this email because you have a StudiPod account.';
const firstName = variable('firstName', 'First name', 'Chiamaka');
const SAMPLE_CONFIRM_LINK = 'https://app.studipod.com/confirm-email?token=sample';
const SAMPLE_DOWNLOAD_LINK = 'https://files.studipod.com/data-exports/sample.json';

/** To the new address: open the link to finish the change. */
const emailChangeConfirm: TemplateDefinition = {
  key: 'candidate.email-change-confirm',
  audience: 'candidate',
  group: 'Your account',
  name: 'Confirm new email',
  description:
    'Sent to the new address when a candidate changes their email in Settings. The email only changes when they open the link.',
  variables: [firstName, variable('validFor', 'How long the link works', '24 hours')],
  fields: [
    common.subject('Confirm your new StudiPod email'),
    common.preview('Open the link to start using this address for StudiPod.'),
    common.eyebrow('Your account'),
    common.heading('Confirm your new email'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'You asked to use this address for StudiPod. Confirm it and you’ll log in with it from now on. Until then, your current email keeps working.',
    ),
    line('buttonLabel', 'Button', 'Confirm my new email', { required: true }),
    text('note', 'Note', 'This link works once and expires in {{validFor}}.'),
    text(
      'ignore',
      'If it wasn’t them',
      'Didn’t ask for this? You can ignore this email and nothing will change.',
    ),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', validFor: '24 hours', link: SAMPLE_CONFIRM_LINK },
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

/** To the current address: someone asked to move the account to another email. */
const emailChangeNotice: TemplateDefinition = {
  key: 'candidate.email-change-notice',
  audience: 'candidate',
  group: 'Your account',
  name: 'Email change requested',
  description:
    'Sent to the current address when a candidate asks to change their email, so the owner knows. The new address is partly hidden.',
  variables: [
    firstName,
    variable('newEmail', 'New address (partly hidden)', 'c•••@g•••.com'),
    variable('when', 'Date and time', '15 Dec 2026, 10:15 AM UTC'),
  ],
  fields: [
    common.subject('Your StudiPod email is being changed'),
    common.preview('Someone asked to use {{newEmail}} for your StudiPod account.'),
    common.eyebrow('Security'),
    common.heading('Your email is being changed'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'On {{when}} someone asked to change the email on your StudiPod account to {{newEmail}}. It only changes if the link we sent there is opened. Until then, keep logging in with this address.',
    ),
    line('noticeTitle', 'Warning title', 'Wasn’t you?'),
    text(
      'noticeText',
      'Warning',
      'Open StudiPod, go to Settings, then Personal information, and cancel the change. Then change your password.',
    ),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', newEmail: 'c•••@g•••.com', when: '15 Dec 2026, 10:15 AM UTC' },
  build: (c) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
    ],
  }),
};

/** Google or Apple was connected to the account while signed in. */
const signInMethodAdded: TemplateDefinition = {
  key: 'candidate.sign-in-method-added',
  audience: 'candidate',
  group: 'Your account',
  name: 'Google or Apple connected',
  description:
    'Sent when a candidate connects Google or Apple in Settings, so they know a new way to log in was added.',
  variables: [
    firstName,
    variable('provider', 'Google or Apple', 'Google'),
    variable('when', 'Date and time', '15 Dec 2026, 10:15 AM UTC'),
  ],
  fields: [
    common.subject('{{provider}} is now connected to StudiPod'),
    common.preview('You can now log in to StudiPod with {{provider}}.'),
    common.eyebrow('Security'),
    common.heading('{{provider}} is connected'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'On {{when}} {{provider}} was connected to your StudiPod account. You can now log in with it.',
    ),
    line('noticeTitle', 'Warning title', 'Wasn’t you?'),
    text(
      'noticeText',
      'Warning',
      'Disconnect it in Settings, then Connected accounts, and change your password straight away.',
    ),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', provider: 'Google', when: '15 Dec 2026, 10:15 AM UTC' },
  build: (c) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
    ],
  }),
};

/** Download your data: the file is ready, with a link that works for 7 days. */
const dataExportReady: TemplateDefinition = {
  key: 'candidate.data-export-ready',
  audience: 'candidate',
  group: 'Your account',
  name: 'Your data is ready',
  description:
    'Sent when the copy of their data a candidate asked for in Settings is ready. The link works for 7 days.',
  variables: [firstName, variable('expiresOn', 'Link expiry date', '22 December 2026')],
  fields: [
    common.subject('Your StudiPod data is ready'),
    common.preview('Download your copy before {{expiresOn}}.'),
    common.eyebrow('Your account'),
    common.heading('Your data is ready'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'The copy of your StudiPod data you asked for is ready to download. The link works until {{expiresOn}}.',
    ),
    line('buttonLabel', 'Button', 'Download my data', { required: true }),
    text(
      'note',
      'Note',
      'Keep the file somewhere safe: it has your account details and the messages you sent. You can also download it from Settings, then Download your data.',
    ),
    common.reason(REASON),
  ],
  sample: { firstName: 'Chiamaka', expiresOn: '22 December 2026', link: SAMPLE_DOWNLOAD_LINK },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      ...button(c.buttonLabel ?? '', d.link),
      ...paragraphs(c.note ?? '', 'note'),
    ],
  }),
};

export const ACCOUNT_SETTINGS_TEMPLATES: readonly TemplateDefinition[] = [
  emailChangeConfirm,
  emailChangeNotice,
  signInMethodAdded,
  dataExportReady,
];
