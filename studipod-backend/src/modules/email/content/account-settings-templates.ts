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

// Emails from the webapp's Settings: changing the email, connecting Google or Apple, two-step
// verification, and Download your data. Short and friendly; links and dates always come from the code.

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

const when = variable('when', 'Date and time', '15 Dec 2026, 10:15 AM UTC');
const SAMPLE_WHEN = '15 Dec 2026, 10:15 AM UTC';

/** A security notice with a "Wasn't you?" warning, the shape every two-step email shares. */
function securityNotice(options: {
  readonly key: TemplateDefinition['key'];
  readonly name: string;
  readonly description: string;
  readonly subject: string;
  readonly preview: string;
  readonly heading: string;
  readonly intro: string;
  readonly noticeText: string;
  readonly extra?: readonly ReturnType<typeof variable>[];
  readonly sample?: Readonly<Record<string, string>>;
}): TemplateDefinition {
  return {
    key: options.key,
    audience: 'candidate',
    group: 'Your account',
    name: options.name,
    description: options.description,
    variables: [firstName, when, ...(options.extra ?? [])],
    fields: [
      common.subject(options.subject),
      common.preview(options.preview),
      common.eyebrow('Security'),
      common.heading(options.heading),
      common.greeting(),
      text('intro', 'Message', options.intro),
      line('noticeTitle', 'Warning title', 'Wasn’t you?'),
      text('noticeText', 'Warning', options.noticeText),
      common.reason(REASON),
    ],
    sample: { firstName: 'Chiamaka', when: SAMPLE_WHEN, ...options.sample },
    build: (c) => ({
      ...frame(c),
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs(c.intro ?? ''),
        ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
      ],
    }),
  };
}

const twoStepOn = securityNotice({
  key: 'candidate.two-step-on',
  name: 'Two-step verification turned on',
  description:
    'Sent when a candidate turns on two-step verification in Settings. From then on, logging in also needs a code from their authenticator app.',
  subject: 'Two-step verification is on',
  preview: 'Logging in to StudiPod now also needs a code from your authenticator app.',
  heading: 'Two-step verification is on',
  intro:
    'On {{when}} two-step verification was turned on for your StudiPod account. From now on, logging in also needs a code from your authenticator app. Keep your recovery codes somewhere safe in case you lose your phone.',
  noticeText:
    'Change your password straight away, then contact StudiPod support so we can check your account.',
});

const twoStepOff = securityNotice({
  key: 'candidate.two-step-off',
  name: 'Two-step verification turned off',
  description:
    'Sent when a candidate turns off two-step verification in Settings. Their recovery codes stop working.',
  subject: 'Two-step verification is off',
  preview: 'Logging in to StudiPod no longer needs a code from your authenticator app.',
  heading: 'Two-step verification is off',
  intro:
    'On {{when}} two-step verification was turned off for your StudiPod account. Logging in no longer needs a code, and your recovery codes no longer work. You can turn it back on in Settings, then Password & security.',
  noticeText:
    'Change your password straight away, turn two-step verification back on, and contact StudiPod support.',
});

const twoStepReset = securityNotice({
  key: 'candidate.two-step-reset',
  name: 'Two-step verification reset by StudiPod',
  description:
    'Sent when StudiPod support turns off a candidate’s two-step verification, usually because they lost their authenticator app.',
  subject: 'StudiPod support turned off your two-step verification',
  preview: 'You can log in with just your password now. Turn it back on in Settings.',
  heading: 'Your two-step verification was reset',
  intro:
    'On {{when}} StudiPod support turned off two-step verification for your account, as you asked. You can log in without a code now. Once you’re in, turn it back on in Settings, then Password & security, with your new phone.',
  noticeText:
    'If you didn’t ask StudiPod support for this, change your password straight away and reply to this email.',
});

const recoveryCodesRegenerated = securityNotice({
  key: 'candidate.recovery-codes-regenerated',
  name: 'New recovery codes made',
  description:
    'Sent when a candidate makes a new set of two-step recovery codes in Settings. The old codes stop working.',
  subject: 'You have new StudiPod recovery codes',
  preview: 'Your old recovery codes no longer work.',
  heading: 'You have new recovery codes',
  intro:
    'On {{when}} a new set of recovery codes was made for your StudiPod account. Your old codes no longer work, so keep the new ones somewhere safe.',
  noticeText:
    'Change your password straight away, then make new recovery codes again in Settings, then Password & security.',
});

const recoveryCodeUsed = securityNotice({
  key: 'candidate.recovery-code-used',
  name: 'A recovery code was used',
  description:
    'Sent when a candidate logs in with a recovery code instead of their authenticator app. Each code works once.',
  subject: 'A recovery code was used on your StudiPod account',
  preview: 'You have {{codesLeft}} recovery codes left.',
  heading: 'A recovery code was used',
  intro:
    'On {{when}} one of your recovery codes was used on your StudiPod account. Each code works once. You have {{codesLeft}} left; you can make a new set in Settings, then Password & security.',
  noticeText:
    'Change your password straight away, make new recovery codes, and contact StudiPod support.',
  extra: [variable('codesLeft', 'Recovery codes left', '9')],
  sample: { codesLeft: '9' },
});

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
  twoStepOn,
  twoStepOff,
  twoStepReset,
  recoveryCodesRegenerated,
  recoveryCodeUsed,
  dataExportReady,
];
