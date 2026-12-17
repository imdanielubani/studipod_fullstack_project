import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Emails for study group membership changes and the partner request expiry reminder. Each
// can be turned off in admin Notifications › Templates › Email, and each person chooses email
// per group in Settings › Notifications. Sent by the worker.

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

export const EVENT_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  groupRemoved,
  groupOwner,
  groupDeleted,
  partnerRequestExpiring,
];
