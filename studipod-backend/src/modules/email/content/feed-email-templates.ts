import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Emails about the feed: something removed by an administrator, and pauses on posting. They
// are account notices, so they are always sent. Each one names the reason the administrator
// gave. Sent by the worker.

const REASON =
  'You are receiving this email because an administrator changed something about your StudiPod feed. These emails are always sent.';
const FEED_LINK = 'https://app.studipod.com/feed';
const PROFILE_LINK = 'https://app.studipod.com/profile';

const feedItem = variable('feedItem', 'Feed item', 'post');
const feedReason = variable('feedReason', 'Reason', 'Shares answers to a live exam.');
const pauseEnds = variable('pauseEnds', 'Pause ends', 'Tue 22 Dec 2026');

const feedRemoved = accountEmail({
  key: 'candidate.feed-removed',
  name: 'Removed from the feed',
  description:
    'Sent when an administrator removes the candidate’s post, reel, comment or photo. Says why.',
  group: 'Safety and moderation',
  eyebrow: 'Feed',
  variables: [feedItem, feedReason],
  subject: 'We removed your {{feedItem}}',
  heading: 'We removed something you shared',
  body: 'We removed your {{feedItem}} from the StudiPod feed because it broke the feed rules.\n\nReason: {{feedReason}}\n\nYou can keep posting. Please check the feed rules before you share again.',
  buttonLabel: 'Open the feed',
  sample: { feedItem: 'post', feedReason: 'Shares answers to a live exam.', link: FEED_LINK },
  reason: REASON,
});

const collectionRemoved = accountEmail({
  key: 'candidate.feed-collection-removed',
  name: 'Collection removed',
  description:
    'Sent when an administrator removes one of the candidate’s profile collections. Says why.',
  group: 'Safety and moderation',
  eyebrow: 'Feed',
  variables: [feedReason],
  subject: 'We removed one of your collections',
  heading: 'We removed a collection from your profile',
  body: 'We removed one of your collections from your StudiPod profile because it broke the feed rules. Nobody can see it now. The posts and reels in it stay on your profile.\n\nReason: {{feedReason}}\n\nPlease check the feed rules before you name a collection again.',
  buttonLabel: 'Open your profile',
  sample: { feedReason: 'The name shares a patient’s details.', link: PROFILE_LINK },
  reason: REASON,
});

const postingPaused = accountEmail({
  key: 'candidate.feed-posting-paused',
  name: 'Posting paused',
  description:
    'Sent when an administrator pauses the candidate’s posting in the feed. Says why and when it ends.',
  group: 'Safety and moderation',
  eyebrow: 'Feed',
  variables: [pauseEnds, feedReason],
  subject: 'You can’t post in the feed until {{pauseEnds}}',
  heading: 'Your posting is paused',
  body: 'You can’t post, share reels or comment in the StudiPod feed until {{pauseEnds}}.\n\nReason: {{feedReason}}\n\nYou can still read, like and save posts, and everything else on StudiPod works as usual.',
  buttonLabel: 'Open the feed',
  sample: {
    pauseEnds: 'Tue 22 Dec 2026',
    feedReason: 'Repeated posts selling exam answers.',
    link: FEED_LINK,
  },
  reason: REASON,
});

const pauseChanged = accountEmail({
  key: 'candidate.feed-pause-changed',
  name: 'Pause on posting changed',
  description: 'Sent when an administrator changes when the pause on the candidate’s posting ends.',
  group: 'Safety and moderation',
  eyebrow: 'Feed',
  variables: [pauseEnds, feedReason],
  subject: 'You can post again from {{pauseEnds}}',
  heading: 'We changed your pause on posting',
  body: 'The pause on your posting now ends on {{pauseEnds}}.\n\nReason: {{feedReason}}\n\nUntil then you can still read, like and save posts.',
  buttonLabel: 'Open the feed',
  sample: { pauseEnds: 'Tue 29 Dec 2026', feedReason: 'Reviewed again.', link: FEED_LINK },
  reason: REASON,
});

const postingRestored = accountEmail({
  key: 'candidate.feed-posting-restored',
  name: 'Posting restored',
  description: 'Sent when an administrator ends the pause on the candidate’s posting early.',
  group: 'Safety and moderation',
  eyebrow: 'Feed',
  subject: 'You can post in the feed again',
  heading: 'Your posting is back',
  body: 'The pause on your posting ended early. You can post, share reels and comment in the StudiPod feed again.',
  buttonLabel: 'Open the feed',
  sample: { link: FEED_LINK },
  reason: REASON,
});

export const FEED_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  feedRemoved,
  collectionRemoved,
  postingPaused,
  pauseChanged,
  postingRestored,
];
