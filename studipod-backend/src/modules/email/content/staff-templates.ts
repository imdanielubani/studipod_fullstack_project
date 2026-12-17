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

// Emails to StudiPod staff (admin dashboard users). Defaults keep the wording
// the emails had before they became editable.

const ADMIN_REASON = 'You are receiving this email because you have a StudiPod Admin account.';
const SUPER_ADMIN_REASON =
  'You are receiving this security notice because you are a StudiPod Super Admin.';
const SAMPLE_ADMIN_LINK = 'https://admin.studipod.com/reset-password?token=sample';

const firstName = variable('firstName', 'First name', 'Daniel');

const signInCode: TemplateDefinition = {
  key: 'staff.sign-in-code',
  audience: 'staff',
  group: 'Sign-in and security',
  name: 'Sign-in code',
  description: 'Sent after the right password, to finish signing in.',
  variables: [
    firstName,
    variable('code', 'Sign-in code', '042917'),
    variable('minutes', 'Minutes the code lasts', '10'),
  ],
  fields: [
    common.subject('{{code}} is your StudiPod Admin sign-in code'),
    common.preview('Your StudiPod Admin sign-in code is {{code}}.'),
    common.eyebrow('StudiPod Admin'),
    common.heading('Your sign-in code'),
    common.greeting(),
    text('intro', 'Message', 'Enter this code to finish signing in to StudiPod Admin.'),
    text(
      'note',
      'Note under the code',
      'The code expires in {{minutes}} minutes and works once. StudiPod will never ask you for it by phone or chat.',
    ),
    line('noticeTitle', 'Warning title', 'Didn’t try to sign in?'),
    text(
      'noticeText',
      'Warning',
      'Someone may know your password. Change it now and tell a Super Admin.',
    ),
    common.reason(ADMIN_REASON),
  ],
  sample: { firstName: 'Daniel', code: '042917', minutes: '10' },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      { type: 'code', code: d.code ?? '' },
      ...paragraphs(c.note ?? '', 'note'),
      ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
    ],
  }),
};

/** Password links: a reset, or setting a password for a new account. */
function passwordLink(kind: 'reset' | 'setup'): TemplateDefinition {
  const reset = kind === 'reset';
  const intro = reset
    ? 'We received a request to reset your StudiPod Admin password.'
    : 'An administrator account has been created for you. Set your password to get started.';
  return {
    key: reset ? 'staff.password-reset' : 'staff.account-setup',
    audience: 'staff',
    group: 'Sign-in and security',
    name: reset ? 'Reset password' : 'Welcome and set password',
    description: reset
      ? 'Sent when an administrator asks to reset their password.'
      : 'Sent when someone is invited to StudiPod Admin.',
    variables: [
      firstName,
      variable('validFor', 'How long the link lasts', reset ? '10 minutes' : '72 hours'),
    ],
    fields: [
      common.subject(
        reset ? 'Reset your StudiPod Admin password' : 'Set up your StudiPod Admin account',
      ),
      common.preview(intro),
      common.eyebrow(reset ? 'Security' : 'Welcome'),
      common.heading(reset ? 'Reset your password' : 'Welcome to StudiPod Admin'),
      common.greeting(),
      text('intro', 'Message', intro),
      line('buttonLabel', 'Button', reset ? 'Reset password' : 'Set your password', {
        required: true,
      }),
      text('note', 'Note', 'This link works once and expires in {{validFor}}.'),
      text(
        'ignore',
        'If it wasn’t them',
        reset
          ? 'If you didn’t ask for this, you can ignore this email: your password won’t change.'
          : 'If you were not expecting this, you can ignore this email.',
      ),
      common.reason(ADMIN_REASON),
    ],
    sample: {
      firstName: 'Daniel',
      validFor: reset ? '10 minutes' : '72 hours',
      link: SAMPLE_ADMIN_LINK,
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
}

const passwordChanged: TemplateDefinition = {
  key: 'staff.password-changed',
  audience: 'staff',
  group: 'Sign-in and security',
  name: 'Password changed',
  description: 'Sent after an administrator’s password is reset or changed.',
  variables: [firstName, variable('when', 'Date and time', '1 Dec 2026, 10:15 AM UTC')],
  fields: [
    common.subject('Your StudiPod Admin password was changed'),
    common.preview('Your StudiPod Admin password was changed on {{when}}.'),
    common.eyebrow('Security'),
    common.heading('Your password was changed'),
    common.greeting(),
    text('intro', 'Message', 'Your StudiPod Admin password was changed on {{when}}.'),
    text(
      'signedOutEverywhere',
      'After a reset link',
      'For your security, you have been signed out on every device.',
    ),
    text(
      'signedOutOtherDevices',
      'After a change while signed in',
      'For your security, you have been signed out on your other devices.',
    ),
    line('noticeTitle', 'Warning title', 'Wasn’t you?'),
    text(
      'noticeText',
      'Warning',
      'Contact a Super Admin immediately so they can lock the account.',
    ),
    common.reason(ADMIN_REASON),
  ],
  sample: { firstName: 'Daniel', when: '1 Dec 2026, 10:15 AM UTC', scope: 'everywhere' },
  build: (c, d) => {
    const scope = d.scope === 'everywhere' ? c.signedOutEverywhere : c.signedOutOtherDevices;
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

const accountLocked: TemplateDefinition = {
  key: 'staff.account-locked',
  audience: 'staff',
  group: 'Alerts for Super Admins',
  name: 'Admin account locked',
  description:
    'Sent to every Super Admin when an administrator account locks after 5 failed sign-ins.',
  variables: [
    firstName,
    variable('lockedEmail', 'Locked account', 'ada.lovelace@studipod.com'),
    variable('unlocksAt', 'Unlocks at', '1 Dec 2026, 10:30 AM UTC'),
    variable('ipAddress', 'IP address', '203.0.113.7'),
  ],
  fields: [
    common.subject('Admin account locked: {{lockedEmail}}'),
    common.preview('{{lockedEmail}} was locked after repeated failed sign-ins.'),
    common.eyebrow('Security alert'),
    common.heading('An admin account was locked'),
    common.greeting(),
    text(
      'intro',
      'Message',
      'This administrator account was locked after 5 failed sign-in attempts. It unlocks automatically.',
    ),
    text(
      'note',
      'Note',
      'If this looks unexpected, review the audit log and contact the account owner.',
    ),
    common.reason(SUPER_ADMIN_REASON),
  ],
  sample: {
    firstName: 'Daniel',
    lockedEmail: 'ada.lovelace@studipod.com',
    unlocksAt: '1 Dec 2026, 10:30 AM UTC',
    ipAddress: '203.0.113.7',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      {
        type: 'details',
        rows: [
          ['Account', d.lockedEmail ?? ''],
          ['Unlocks at', d.unlocksAt ?? ''],
          ['Last attempt from', d.ipAddress ?? ''],
        ],
      },
      ...paragraphs(c.note ?? '', 'note'),
    ],
  }),
};

const accessRequest: TemplateDefinition = {
  key: 'staff.access-request',
  audience: 'staff',
  group: 'Alerts for Super Admins',
  name: 'Access request',
  description: 'Sent to every Super Admin when a staff member asks for access to StudiPod Admin.',
  variables: [
    firstName,
    variable('requesterName', 'Their name', 'Nora Okafor'),
    variable('requesterEmail', 'Their email', 'nora.okafor@studipod.com'),
  ],
  fields: [
    common.subject('Admin access request from {{requesterEmail}}'),
    common.preview('{{requesterName}} asked for access to StudiPod Admin.'),
    common.eyebrow('Access request'),
    common.heading('New access request'),
    common.greeting(),
    text('intro', 'Message', 'A StudiPod staff member has asked for access to the admin console.'),
    line('buttonLabel', 'Button', 'Open StudiPod Admin', { required: true }),
    text('note', 'Note', 'Assign a role only if they need it for their work.'),
    common.reason(SUPER_ADMIN_REASON),
  ],
  sample: {
    firstName: 'Daniel',
    requesterName: 'Nora Okafor',
    requesterEmail: 'nora.okafor@studipod.com',
    link: 'https://admin.studipod.com',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      {
        type: 'details',
        rows: [
          ['Name', d.requesterName ?? ''],
          ['Email', d.requesterEmail ?? ''],
        ],
      },
      ...button(c.buttonLabel ?? '', d.link),
      ...paragraphs(c.note ?? '', 'note'),
    ],
  }),
};

const signInReported: TemplateDefinition = {
  key: 'staff.sign-in-reported',
  audience: 'staff',
  group: 'Alerts for Super Admins',
  name: 'Suspicious sign-in reported',
  description:
    'Sent to every Super Admin when an administrator reports a failed sign-in that wasn’t them.',
  variables: [
    firstName,
    variable('reporterName', 'Their name', 'Nora Okafor'),
    variable('reporterEmail', 'Their email', 'nora.okafor@studipod.com'),
    variable('attemptAt', 'Attempt at', '2026-12-01 09:58 UTC'),
    variable('from', 'From', 'Lagos, NG · 203.0.113.7'),
  ],
  fields: [
    common.subject('Suspicious sign-in reported by {{reporterEmail}}'),
    common.preview('{{reporterName}} reported a failed sign-in that wasn’t them.'),
    common.eyebrow('Security alert'),
    common.heading('A failed sign-in was reported'),
    common.greeting(),
    text(
      'intro',
      'Message',
      '{{reporterName}} says this failed sign-in attempt on their account was not them.',
    ),
    text(
      'advice',
      'Advice',
      'Someone may be trying to get into this account. Review the audit log, and lock the account if the attempts continue.',
    ),
    common.reason(SUPER_ADMIN_REASON),
  ],
  sample: {
    firstName: 'Daniel',
    reporterName: 'Nora Okafor',
    reporterEmail: 'nora.okafor@studipod.com',
    attemptAt: '2026-12-01 09:58 UTC',
    from: 'Lagos, NG · 203.0.113.7',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      {
        type: 'details',
        rows: [
          ['Account', d.reporterEmail ?? ''],
          ['Attempt at', d.attemptAt ?? ''],
          ['From', d.from ?? ''],
        ],
      },
      ...notice('', c.advice ?? ''),
    ],
  }),
};

const actionCode: TemplateDefinition = {
  key: 'staff.action-code',
  audience: 'staff',
  group: 'Changes to candidate accounts',
  name: 'Confirm a change',
  description:
    'Sent when an administrator blocks, unblocks or reactivates a candidate, shows their contact details or closes their account.',
  variables: [
    firstName,
    variable('code', 'Confirmation code', '731205'),
    variable('action', 'The change', 'blocking usr_2f81c0aa'),
    variable('minutes', 'Minutes the code lasts', '10'),
  ],
  fields: [
    common.subject('{{code}} is your StudiPod Admin confirmation code'),
    common.preview('Your code to confirm {{action}} is {{code}}.'),
    common.eyebrow('StudiPod Admin'),
    common.heading('Confirm this change'),
    common.greeting(),
    text('intro', 'Message', 'Enter this code in StudiPod Admin to confirm {{action}}.'),
    text(
      'note',
      'Note under the code',
      'The code expires in {{minutes}} minutes and works once. StudiPod will never ask you for it by phone or chat.',
    ),
    line('noticeTitle', 'Warning title', 'Didn’t ask for this?'),
    text(
      'noticeText',
      'Warning',
      'Someone may be using your account. Change your password now and tell a Super Admin.',
    ),
    common.reason(ADMIN_REASON),
  ],
  sample: { firstName: 'Daniel', code: '731205', action: 'blocking usr_2f81c0aa', minutes: '10' },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      { type: 'code', code: d.code ?? '' },
      ...paragraphs(c.note ?? '', 'note'),
      ...notice(c.noticeTitle ?? '', c.noticeText ?? ''),
    ],
  }),
};

const messagesOpened: TemplateDefinition = {
  key: 'staff.messages-opened',
  audience: 'staff',
  group: 'Alerts for Super Admins',
  name: 'Private messages opened',
  description:
    'Sent to every other Super Admin when an administrator opens reported private messages in Moderation.',
  variables: [
    firstName,
    variable('adminName', 'Who opened them', 'Tobi Okonkwo'),
    variable('caseNumber', 'Report', 'RPT-2059'),
    variable('reason', 'Their reason', 'Checking the harassment report before deciding.'),
    variable('until', 'Access ends', '2026-12-12 11:31 UTC'),
  ],
  fields: [
    common.subject('{{adminName}} opened reported messages on {{caseNumber}}'),
    common.preview('Access lasts 30 minutes and covers only the reported messages.'),
    common.eyebrow('Privacy alert'),
    common.heading('Reported messages were opened'),
    common.greeting(),
    text(
      'intro',
      'Message',
      '{{adminName}} opened the reported private messages on {{caseNumber}}. Access lasts 30 minutes and covers only the reported messages.',
    ),
    text('advice', 'Advice', 'If this wasn’t expected, check the case and the audit log.'),
    common.reason(SUPER_ADMIN_REASON),
  ],
  sample: {
    firstName: 'Daniel',
    adminName: 'Tobi Okonkwo',
    caseNumber: 'RPT-2059',
    reason: 'Checking the harassment report before deciding.',
    until: '2026-12-12 11:31 UTC',
  },
  build: (c, d) => ({
    ...frame(c),
    blocks: [
      ...paragraphs(c.greeting ?? ''),
      ...paragraphs(c.intro ?? ''),
      {
        type: 'details',
        rows: [
          ['Report', d.caseNumber ?? ''],
          ['Reason given', d.reason ?? ''],
          ['Access ends', d.until ?? ''],
        ],
      },
      ...notice('', c.advice ?? ''),
    ],
  }),
};

export const STAFF_TEMPLATES: readonly TemplateDefinition[] = [
  signInCode,
  passwordLink('reset'),
  passwordLink('setup'),
  passwordChanged,
  accountLocked,
  accessRequest,
  signInReported,
  actionCode,
  messagesOpened,
];
