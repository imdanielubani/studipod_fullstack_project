import { formatLongDay, pauseEnd } from '../lib/time';
import type {
  AccessItem,
  ActivityEntry,
  CommentItem,
  ContentItem,
  DecisionKind,
  FeedChange,
  FeedDecision,
  FeedHistoryEntry,
  FeedPerson,
  FeedState,
  PhotoItem,
} from './contract';
import { createSampleFeed } from './sample-data';

/**
 * The feed kept in this browser tab. Every change replaces the state with a new copy and
 * adds a line to the activity log, as the feed endpoints will. Nothing leaves the browser.
 */
let state: FeedState = createSampleFeed();
let sequence = 0;

let latencyMs = 350;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How long each read and change takes (tests use 0). */
export function setFeedLatency(ms: number): void {
  latencyMs = ms;
}

/** Starts again from the sample feed (tests use it between cases). */
export function resetFeed(next: FeedState = createSampleFeed()): void {
  state = next;
  sequence = 0;
}

export function feedSnapshot(): FeedState {
  return state;
}

export async function readFeed(): Promise<FeedState> {
  await wait(latencyMs);
  return state;
}

export async function changeFeed(change: FeedChange, actor: string): Promise<FeedState> {
  await wait(latencyMs);
  state = applyChange(state, change, actor, new Date());
  return state;
}

const TOLD_EVERYWHERE = 'by email and in the app';
const TOLD_IN_APP = 'in a notification';

type ActivityInput = Omit<ActivityEntry, 'id' | 'at' | 'admin'>;

function log(current: FeedState, input: ActivityInput, actor: string, at: string): FeedState {
  sequence += 1;
  const entry: ActivityEntry = { ...input, id: `activity-new-${sequence}`, at, admin: actor };
  return { ...current, activity: [entry, ...current.activity] };
}

function historyLine(at: string, title: string, detail: string): FeedHistoryEntry {
  return { at, title, detail };
}

const replace = <T extends { id: string }>(items: ReadonlyArray<T>, next: T) =>
  items.map((item) => (item.id === next.id ? next : item));

function find<T extends { id: string }>(items: ReadonlyArray<T>, id: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error('This item no longer exists.');
  return found;
}

function personRef(person: FeedPerson) {
  return { person: person.fullName, personExam: person.exam };
}

const DECISION_LABELS: Record<DecisionKind, (noun: string) => string> = {
  remove: (noun) => `Remove ${noun}`,
  removeAndPause: (noun) => `Remove ${noun} and pause posting for 7 days`,
  hide: (noun) => `Hide ${noun}`,
  dismiss: () => 'Dismiss reports',
};

export function decisionLabel(kind: DecisionKind, noun: string): string {
  return DECISION_LABELS[kind](noun);
}

/** Pause someone's posting, or move the end of the pause they're already on. */
function pause(
  current: FeedState,
  person: FeedPerson,
  days: number,
  reason: string,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  const until = pauseEnd(days, now);
  const active = current.access.find(
    (item) => item.person.id === person.id && item.status === 'paused',
  );
  sequence += 1;
  const next: AccessItem = active
    ? { ...active, until, reason, by: actor, startedAt: at }
    : {
        id: `pause-new-${sequence}`,
        person,
        status: 'paused',
        reason,
        by: actor,
        startedAt: at,
        until,
      };
  const access = active ? replace(current.access, next) : [next, ...current.access];
  return log(
    { ...current, access },
    {
      area: 'access',
      action: 'Paused posting',
      target: person.fullName,
      ...personRef(person),
      reason,
      detail: `${days} days`,
      told: TOLD_EVERYWHERE,
      confirmedWithCode: true,
      link: null,
    },
    actor,
    at,
  );
}

type ContentAction = Extract<FeedChange, { kind: 'content' }>['action'];

const CONTENT_ACTIONS: Record<
  ContentAction,
  {
    status?: ContentItem['status'];
    keepModeration?: boolean;
    verb: string;
    history: string;
    told: string;
    code: boolean;
  }
> = {
  hide: { status: 'hidden', verb: 'Hid', history: 'Hidden', told: TOLD_IN_APP, code: false },
  unhide: { status: 'live', verb: 'Unhid', history: 'Unhidden', told: TOLD_IN_APP, code: false },
  remove: {
    status: 'removed',
    verb: 'Removed',
    history: 'Removed',
    told: TOLD_EVERYWHERE,
    code: true,
  },
  restore: {
    status: 'live',
    verb: 'Restored',
    history: 'Restored',
    told: TOLD_IN_APP,
    code: false,
  },
  approve: {
    status: 'live',
    verb: 'Approved',
    history: 'Approved',
    told: TOLD_IN_APP,
    code: false,
  },
  decline: {
    status: 'removed',
    verb: 'Declined',
    history: 'Declined',
    told: TOLD_IN_APP,
    code: false,
  },
  commentsOff: {
    keepModeration: true,
    verb: 'Turned off comments on',
    history: 'Comments turned off',
    told: TOLD_IN_APP,
    code: false,
  },
  commentsOn: {
    keepModeration: true,
    verb: 'Turned on comments on',
    history: 'Comments turned on',
    told: TOLD_IN_APP,
    code: false,
  },
};

function changeContent(
  current: FeedState,
  change: Extract<FeedChange, { kind: 'content' }>,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  const item = find(current.content, change.id);
  const rule = CONTENT_ACTIONS[change.action];
  const takesOff = rule.status === 'hidden' || rule.status === 'removed';
  const next: ContentItem = {
    ...item,
    status: rule.status ?? item.status,
    commentsOff:
      change.action === 'commentsOff'
        ? true
        : change.action === 'commentsOn'
          ? false
          : item.commentsOff,
    moderation: rule.keepModeration
      ? item.moderation
      : takesOff
        ? { by: actor, at, reason: change.reason }
        : null,
    history: [
      ...item.history,
      historyLine(at, `${rule.history} by ${actor}`, change.reason || 'No reason needed.'),
    ],
  };
  // Photos waiting with a first post go live, or are removed, with it.
  const photos =
    change.action === 'approve' || change.action === 'decline'
      ? current.photos.map((photo) =>
          photo.author.id === item.author.id && photo.status === 'held'
            ? {
                ...photo,
                status: change.action === 'approve' ? ('live' as const) : ('removed' as const),
                moderation:
                  change.action === 'decline' ? { by: actor, at, reason: change.reason } : null,
              }
            : photo,
        )
      : current.photos;
  const area = item.kind === 'post' ? 'posts' : 'reels';
  return log(
    { ...current, content: replace(current.content, next), photos },
    {
      area,
      action: `${rule.verb} ${item.kind}`,
      target: item.number,
      ...personRef(item.author),
      reason: change.reason || (change.action === 'approve' ? 'First post, follows the rules' : ''),
      detail: null,
      told: rule.told,
      confirmedWithCode: rule.code,
      link: { area, id: item.id },
    },
    actor,
    at,
  );
}

function changeComment(
  current: FeedState,
  change: Extract<FeedChange, { kind: 'comment' }>,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  const item = find(current.comments, change.id);
  const status: CommentItem['status'] = change.action === 'remove' ? 'removed' : 'live';
  const title =
    change.action === 'remove'
      ? 'Removed'
      : change.action === 'restore'
        ? 'Restored'
        : 'Reports dismissed';
  const next: CommentItem = {
    ...item,
    status,
    moderation: change.action === 'remove' ? { by: actor, at, reason: change.reason } : null,
    history: [...item.history, historyLine(at, `${title} by ${actor}`, change.reason)],
  };
  return log(
    { ...current, comments: replace(current.comments, next) },
    {
      area: 'comments',
      action:
        change.action === 'remove'
          ? 'Removed comment'
          : change.action === 'restore'
            ? 'Restored comment'
            : 'Dismissed reports',
      target: item.number,
      ...personRef(item.author),
      reason: change.reason,
      detail: null,
      told: change.action === 'dismiss' ? null : TOLD_IN_APP,
      confirmedWithCode: change.action === 'remove',
      link: { area: 'comments', id: item.id },
    },
    actor,
    at,
  );
}

const PHOTO_ACTIONS = {
  remove: { title: 'Removed', action: 'Removed photo' },
  restore: { title: 'Restored', action: 'Restored photo' },
  dismiss: { title: 'Reports dismissed', action: 'Dismissed reports' },
  askDescription: { title: 'Asked for a description', action: 'Asked to describe' },
} as const;

function changePhoto(
  current: FeedState,
  change: Extract<FeedChange, { kind: 'photo' }>,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  const item = find(current.photos, change.id);
  const rule = PHOTO_ACTIONS[change.action];
  const reason =
    change.action === 'askDescription' ? 'No description for screen readers' : change.reason;
  const next: PhotoItem = {
    ...item,
    status:
      change.action === 'remove'
        ? 'removed'
        : change.action === 'askDescription'
          ? item.status
          : 'live',
    moderation:
      change.action === 'remove'
        ? { by: actor, at, reason }
        : change.action === 'askDescription'
          ? item.moderation
          : null,
    descriptionAskedAt: change.action === 'askDescription' ? at : item.descriptionAskedAt,
    history: [...item.history, historyLine(at, `${rule.title} by ${actor}`, reason)],
  };
  return log(
    { ...current, photos: replace(current.photos, next) },
    {
      area: 'photos',
      action: rule.action,
      target: `IMG ${item.fileName}`,
      ...personRef(item.author),
      reason,
      detail: null,
      told: change.action === 'dismiss' ? null : TOLD_IN_APP,
      confirmedWithCode: false,
      link: { area: 'photos', id: item.id },
    },
    actor,
    at,
  );
}

const NOUNS = { posts: 'post', reels: 'reel', comments: 'comment', photos: 'photo' } as const;

function decide(
  current: FeedState,
  change: Extract<FeedChange, { kind: 'decide' }>,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  const noun = NOUNS[change.area];
  const decision: FeedDecision = {
    kind: change.decision,
    label: decisionLabel(change.decision, noun),
    reason: change.reason,
    by: actor,
    at,
    toldAuthor: change.tellAuthor,
  };
  const takesDown = change.decision === 'remove' || change.decision === 'removeAndPause';
  const moderation =
    takesDown || change.decision === 'hide' ? { by: actor, at, reason: change.reason } : null;
  const line = historyLine(at, `Decided by ${actor}`, `${decision.label}. ${change.reason}`);
  let next: FeedState = current;
  let author: FeedPerson;
  let target: string;

  if (change.area === 'posts' || change.area === 'reels') {
    const item = find(current.content, change.id);
    author = item.author;
    target = item.number;
    next = {
      ...current,
      content: replace(current.content, {
        ...item,
        status: takesDown ? 'removed' : change.decision === 'hide' ? 'hidden' : 'live',
        moderation,
        decision,
        history: [...item.history, line],
      }),
    };
  } else if (change.area === 'comments') {
    const item = find(current.comments, change.id);
    author = item.author;
    target = item.number;
    next = {
      ...current,
      comments: replace(current.comments, {
        ...item,
        status: takesDown ? 'removed' : 'live',
        moderation,
        decision,
        history: [...item.history, line],
      }),
    };
  } else {
    const item = find(current.photos, change.id);
    author = item.author;
    target = `IMG ${item.fileName}`;
    next = {
      ...current,
      photos: replace(current.photos, {
        ...item,
        status: takesDown ? 'removed' : 'live',
        moderation,
        decision,
        history: [...item.history, line],
      }),
    };
  }

  next = log(
    next,
    {
      area: change.area,
      action:
        change.decision === 'dismiss'
          ? 'Dismissed reports'
          : change.decision === 'hide'
            ? `Hid ${noun}`
            : `Removed ${noun}`,
      target,
      ...personRef(author),
      reason: change.reason,
      detail: null,
      told: change.tellAuthor ? TOLD_EVERYWHERE : null,
      confirmedWithCode: true,
      link: { area: change.area, id: change.id },
    },
    actor,
    at,
  );
  return change.decision === 'removeAndPause'
    ? pause(next, author, 7, change.reason, actor, now)
    : next;
}

/** The feed after one change. Pure apart from the activity numbering. */
export function applyChange(
  current: FeedState,
  change: FeedChange,
  actor: string,
  now: Date,
): FeedState {
  const at = now.toISOString();
  switch (change.kind) {
    case 'content':
      return changeContent(current, change, actor, now);
    case 'comment':
      return changeComment(current, change, actor, now);
    case 'photo':
      return changePhoto(current, change, actor, now);
    case 'decide':
      return decide(current, change, actor, now);
    case 'pause': {
      const person = [
        ...current.content.map((item) => item.author),
        ...current.comments.map((item) => item.author),
        ...current.photos.map((item) => item.author),
        ...current.access.map((item) => item.person),
      ].find((candidate) => candidate.id === change.personId);
      if (!person) throw new Error('This candidate no longer exists.');
      return pause(current, person, change.days, change.reason, actor, now);
    }
    case 'changeEnd': {
      const item = find(current.access, change.accessId);
      return log(
        { ...current, access: replace(current.access, { ...item, until: change.until }) },
        {
          area: 'access',
          action: 'Changed pause end',
          target: item.person.fullName,
          ...personRef(item.person),
          reason: change.reason,
          detail: `Until ${formatLongDay(change.until)}`,
          told: TOLD_EVERYWHERE,
          confirmedWithCode: true,
          link: null,
        },
        actor,
        at,
      );
    }
    case 'restoreAccess': {
      const item = find(current.access, change.accessId);
      return log(
        {
          ...current,
          access: replace(current.access, { ...item, status: 'restoredEarly', until: at }),
        },
        {
          area: 'access',
          action: 'Posting restored',
          target: item.person.fullName,
          ...personRef(item.person),
          reason: change.reason,
          detail: 'Early',
          told: TOLD_EVERYWHERE,
          confirmedWithCode: false,
          link: null,
        },
        actor,
        at,
      );
    }
  }
}
