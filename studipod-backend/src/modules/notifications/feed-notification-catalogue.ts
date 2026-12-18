import type { CatalogueEntry } from './notification-catalogue';

// Notices about the feed: what an administrator did to someone's post, reel, comment or photo,
// the outcome of a report they sent, and pauses on their posting. Account notices: always on,
// like Moderation's. Part of NOTIFICATION_CATALOGUE; kept here so the main catalogue stays
// readable. Type-only imports: no import cycle at runtime.

const inApp = (title: string, body: string) => ({ inApp: { title, body } });

export const FEED_NOTIFICATIONS: readonly CatalogueEntry[] = [
  {
    key: 'feed.removed',
    group: 'account',
    channels: ['inApp', 'email'],
    isAlwaysOn: true,
    name: 'Removed from the feed',
    sentWhen:
      'An administrator removes your post, reel, comment or photo, on its own or after reports. Says why.',
    emailTemplate: 'candidate.feed-removed',
    defaults: inApp('Your {{feedItem}} was removed', 'Reason: {{feedReason}}'),
    fallbackBody: 'Open the feed rules to see what is allowed.',
  },
  {
    key: 'feed.hidden',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Hidden from the feed',
    sentWhen: 'An administrator decides to hide your post or reel after reports. Says why.',
    emailTemplate: null,
    defaults: inApp(
      'Your {{feedItem}} is hidden',
      'Only you can see it now. Reason: {{feedReason}}',
    ),
    fallbackBody: 'Only you can see it now.',
  },
  {
    key: 'feed.restored',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Back in the feed',
    sentWhen: 'An administrator restores or unhides your post, reel, comment or photo.',
    emailTemplate: null,
    defaults: inApp(
      'Your {{feedItem}} is back',
      'It’s in the feed again for everyone it was shared with.',
    ),
    fallbackBody: 'It’s in the feed again.',
  },
  {
    key: 'feed.comments-off',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Comments turned off',
    sentWhen: 'An administrator turns off comments on your post or reel.',
    emailTemplate: null,
    defaults: inApp(
      'Comments turned off',
      'No one can add new comments to your {{feedItem}}. Existing comments stay visible.',
    ),
    fallbackBody: 'No one can add new comments to it.',
  },
  {
    key: 'feed.comments-on',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Comments turned on',
    sentWhen: 'An administrator turns comments back on for your post or reel.',
    emailTemplate: null,
    defaults: inApp('Comments turned on', 'People can comment on your {{feedItem}} again.'),
    fallbackBody: 'People can comment on it again.',
  },
  {
    key: 'feed.describe-photo',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Describe a photo',
    sentWhen: 'An administrator asks you to add a description to a photo you posted.',
    emailTemplate: null,
    defaults: inApp(
      'Add a description to your photo',
      'It helps people who use screen readers. Open your post to add one.',
    ),
    fallbackBody: 'Open your post to add a description.',
  },
  {
    key: 'feed.report-reviewed',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Feed report reviewed',
    sentWhen:
      'An administrator decides on a post, reel, comment, photo or collection you reported. Never says who decided.',
    emailTemplate: null,
    defaults: inApp('We reviewed your report', 'Thanks for telling us. {{feedOutcome}}'),
    fallbackBody: 'Thanks for telling us.',
  },
  {
    key: 'feed.collection-removed',
    group: 'account',
    channels: ['inApp', 'email'],
    isAlwaysOn: true,
    name: 'Collection removed',
    sentWhen:
      'An administrator removes one of your profile collections, on its own or after reports. Says why.',
    emailTemplate: 'candidate.feed-collection-removed',
    defaults: inApp(
      'Your collection was removed',
      'Nobody can see it now. The posts in it stay on your profile. Reason: {{feedReason}}',
    ),
    fallbackBody: 'The posts in it stay on your profile.',
  },
  {
    key: 'feed.collection-renamed',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Collection renamed',
    sentWhen:
      'An administrator gives one of your profile collections a new name after reports. Says why.',
    emailTemplate: null,
    defaults: inApp('We renamed your collection', 'Reason: {{feedReason}}'),
    fallbackBody: 'Open your profile to see its new name.',
  },
  {
    key: 'feed.collection-restored',
    group: 'account',
    channels: ['inApp'],
    isAlwaysOn: true,
    name: 'Collection back',
    sentWhen: 'An administrator restores one of your profile collections.',
    emailTemplate: null,
    defaults: inApp('Your collection is back', 'It’s on your profile again.'),
    fallbackBody: 'It’s on your profile again.',
  },
  {
    key: 'feed.posting-paused',
    group: 'account',
    channels: ['inApp', 'email'],
    isAlwaysOn: true,
    name: 'Posting paused',
    sentWhen: 'An administrator pauses your posting. You can still read, like and save.',
    emailTemplate: 'candidate.feed-posting-paused',
    defaults: inApp('You can’t post until {{pauseEnds}}', 'Reason: {{feedReason}}'),
    fallbackBody: 'You can still read, like and save posts.',
  },
  {
    key: 'feed.pause-changed',
    group: 'account',
    channels: ['inApp', 'email'],
    isAlwaysOn: true,
    name: 'Pause on posting changed',
    sentWhen: 'An administrator changes when the pause on your posting ends.',
    emailTemplate: 'candidate.feed-pause-changed',
    defaults: inApp('You can post again from {{pauseEnds}}', 'Reason: {{feedReason}}'),
    fallbackBody: 'We changed when your pause on posting ends.',
  },
  {
    key: 'feed.posting-restored',
    group: 'account',
    channels: ['inApp', 'email'],
    isAlwaysOn: true,
    name: 'Posting restored',
    sentWhen: 'An administrator ends the pause on your posting early.',
    emailTemplate: 'candidate.feed-posting-restored',
    defaults: inApp('You can post again', 'The pause on your posting ended early.'),
    fallbackBody: 'The pause on your posting ended early.',
  },
];

/** Feed notices open the feed; notices about a collection open the candidate's profile. */
export function feedHrefFor(key: string): string | null {
  if (key.startsWith('feed.collection-')) return '/profile';
  return key.startsWith('feed.') ? '/feed' : null;
}
