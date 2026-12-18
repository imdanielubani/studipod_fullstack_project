import { accountEmail } from './candidate-templates';
import {
  button,
  common,
  frame,
  line,
  paragraphs,
  text,
  variable,
  type TemplateData,
  type TemplateDefinition,
} from './template-definition';
import type { EmailBlock } from '../templates/email-layout';

// Emails for study group membership changes, the study group digest and the partner request
// expiry reminder. Each notice email can be turned off in admin Notifications › Templates ›
// Email, and each person chooses email per group in Settings › Notifications, and whether
// study group emails come one by one or in a digest. Sent by the worker.

const SETTINGS_REASON =
  'You are receiving this email because email is on for this kind of notice in your StudiPod settings. You can change it in Settings › Notifications.';
const GROUPS_LINK = 'https://app.studipod.com/groups';

const groupName = variable('groupName', 'Group name', 'Final FRCA, Sep 2027');
const partnerName = variable('partnerName', 'Partner name', 'Daniel Ubani');

const groupRemoved = accountEmail({
  key: 'candidate.group-removed',
  name: 'Removed from a group',
  description:
    'Sent when the group admin, a moderator or StudiPod removes the candidate from a study group. It never says who did it.',
  group: 'Study groups',
  eyebrow: 'Study groups',
  variables: [groupName],
  subject: 'You were removed from {{groupName}}',
  heading: 'You were removed from a study group',
  body: 'You are no longer a member of {{groupName}}, and its chat has left your Messages.\n\nYou can still find and join other groups for your exam.',
  buttonLabel: 'Open Groups',
  sample: { groupName: 'Final FRCA, Sep 2027', link: GROUPS_LINK },
  reason: SETTINGS_REASON,
});

const groupOwner = accountEmail({
  key: 'candidate.group-owner',
  name: 'Made the group admin',
  description:
    'Sent when the group admin hands a study group on to the candidate, or StudiPod makes them its admin.',
  group: 'Study groups',
  eyebrow: 'Study groups',
  variables: [groupName],
  subject: 'You’re now the admin of {{groupName}}',
  heading: 'You’re a study group admin now',
  body: 'You’re now the admin of {{groupName}}. You can edit the group, choose moderators, invite your partners and remove members.',
  buttonLabel: 'Open the group',
  sample: { groupName: 'Final FRCA, Sep 2027', link: `${GROUPS_LINK}/group-id` },
  reason: SETTINGS_REASON,
});

const groupDeleted = accountEmail({
  key: 'candidate.group-deleted',
  name: 'Group deleted',
  description:
    'Sent to every member when the group admin or StudiPod deletes a study group, except the person who deleted it.',
  group: 'Study groups',
  eyebrow: 'Study groups',
  variables: [groupName],
  subject: '{{groupName}} was deleted',
  heading: 'A study group you were in was deleted',
  body: '{{groupName}} was deleted and its chat is closed.\n\nYou can find another group for your exam, or create your own with StudiPod Plus.',
  buttonLabel: 'Open Groups',
  sample: { groupName: 'Final FRCA, Sep 2027', link: GROUPS_LINK },
  reason: SETTINGS_REASON,
});

const partnerRequestExpiring = accountEmail({
  key: 'candidate.partner-request-expiring',
  name: 'Partner request expiring',
  description:
    'Sent once, 24 hours before a partner request the candidate hasn’t answered expires. Never between people who blocked each other.',
  group: 'Partners',
  eyebrow: 'Find partners',
  variables: [partnerName],
  subject: '{{partnerName}}’s partner request expires tomorrow',
  heading: 'A partner request expires tomorrow',
  body: '{{partnerName}} asked to be your study partner and the request expires tomorrow.\n\nOpen Find partners › Requests to see their profile and accept or decline. Declining is private.',
  buttonLabel: 'See the request',
  sample: { partnerName: 'Daniel Ubani', link: 'https://app.studipod.com/partners?tab=requests' },
  reason: SETTINGS_REASON,
});

/** One update listed in the study group digest (sent as JSON in the `updates` data). */
export interface DigestUpdate {
  readonly groupName: string;
  readonly text: string;
  readonly link: string;
}

/** The updates of a digest from its data; anything malformed is left out. */
export function digestUpdatesOf(data: TemplateData): DigestUpdate[] {
  try {
    const parsed: unknown = JSON.parse(data.updates ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DigestUpdate =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as DigestUpdate).groupName === 'string' &&
        typeof (item as DigestUpdate).text === 'string' &&
        typeof (item as DigestUpdate).link === 'string',
    );
  } catch {
    return [];
  }
}

const DIGEST_SAMPLE_UPDATES: readonly DigestUpdate[] = [
  {
    groupName: 'Final FRCA, Sep 2027',
    text: 'You’re now the admin of Final FRCA, Sep 2027. You can edit it, choose moderators and invite people.',
    link: `${GROUPS_LINK}/group-id`,
  },
  {
    groupName: 'Pharmacology night owls',
    text: 'Pharmacology night owls was deleted and its chat is closed.',
    link: GROUPS_LINK,
  },
];

/**
 * Study group updates held for a daily (08:00) or weekly (Monday 08:00) digest, chosen in
 * Settings › Notifications. The list itself comes from the code; the words around it can be
 * edited.
 */
const groupDigest: TemplateDefinition = {
  key: 'candidate.group-digest',
  audience: 'candidate',
  group: 'Study groups',
  name: 'Study group digest',
  description:
    'Sent at 08:00 in the candidate’s time zone, daily or on Mondays, to candidates who chose an email digest for study group updates. Lists each update with its group and a link. Not sent when nothing happened.',
  variables: [
    variable('firstName', 'First name', 'Chiamaka'),
    variable('updateCount', 'Number of updates', '2 updates'),
    variable('period', 'Period', 'since yesterday'),
  ],
  fields: [
    common.subject('Your study group updates'),
    common.preview('You have {{updateCount}} from your study groups {{period}}.'),
    common.eyebrow('Study groups'),
    common.heading('Your study group updates'),
    common.greeting(),
    text('intro', 'Message', 'You have {{updateCount}} from your study groups {{period}}.', {
      required: true,
    }),
    line('linkLabel', 'Link under each update', 'Open in StudiPod', { required: true }),
    line('buttonLabel', 'Button', 'Open Groups'),
    text(
      'closing',
      'Closing line',
      'You get these updates in one email because you chose a digest. You can change it in Settings › Notifications.',
    ),
    common.reason(SETTINGS_REASON),
  ],
  sample: {
    firstName: 'Chiamaka',
    updateCount: '2 updates',
    period: 'since yesterday',
    updates: JSON.stringify(DIGEST_SAMPLE_UPDATES),
    link: GROUPS_LINK,
  },
  build: (c, d) => {
    const updates: EmailBlock[] = digestUpdatesOf(d).map((update) => ({
      type: 'update',
      title: update.groupName,
      text: update.text,
      href: update.link,
      linkLabel: c.linkLabel || 'Open in StudiPod',
    }));
    const more = Number(d.moreCount ?? 0);
    return {
      ...frame(c),
      blocks: [
        ...paragraphs(c.greeting ?? ''),
        ...paragraphs(c.intro ?? ''),
        ...updates,
        ...(more > 0
          ? paragraphs(`And ${more} more ${more === 1 ? 'update' : 'updates'} in StudiPod.`, 'note')
          : []),
        ...button(c.buttonLabel ?? '', d.link),
        ...paragraphs(c.closing ?? '', 'note'),
      ],
    };
  },
};

export const EVENT_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  groupRemoved,
  groupOwner,
  groupDeleted,
  groupDigest,
  partnerRequestExpiring,
];
