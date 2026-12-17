import type { BadgeTone } from '@/components/ui/badge';

import type {
  CommentItem,
  ContentItem,
  DecisionKind,
  FeedDecision,
  FeedHistoryEntry,
  FeedModeration,
  FeedPerson,
  FeedReport,
  FeedState,
  PhotoItem,
} from '../../api/contract';
import {
  COMMENT_STATUS,
  CONTENT_STATUS,
  PHOTO_STATUS,
  contentKindLine,
  contentWhere,
  onLine,
  postOf,
} from '../../lib/format';
import { formatFeedWhenInSentence } from '../../lib/time';
import {
  commentMenu,
  contentMenu,
  photoMenu,
  type FeedAbilities,
  type FeedMenuEntry,
} from '../feed-actions';
import { itemHref, type ReviewArea } from '../feed-ui';

export type Evidence = {
  kind: 'post' | 'reel' | 'comment' | 'photo';
  /** "Post", "Reel · 0:58", "Comment on a reel", "Photo · exam-room.jpg". */
  label: string;
  text: string;
  /** The photo description, or where a comment was left. */
  detail: string | null;
};

/** One reported (or reportable) item, whatever its kind, as the review page shows it. */
export type ReviewModel = {
  area: ReviewArea;
  id: string;
  number: string;
  /** "post", "reel", "comment", "photo". */
  noun: string;
  status: string;
  badge: { label: string; tone: BadgeTone };
  /** "Question in Final FRCA, posted today at 9:12 AM". */
  subtitle: string;
  author: FeedPerson;
  /** "Post", "Comment on a reel", "Photo in a post". */
  where: string;
  postedAt: string;
  sharedWith: string | null;
  reports: number;
  report: FeedReport | null;
  decision: FeedDecision | null;
  moderation: FeedModeration | null;
  history: ReadonlyArray<FeedHistoryEntry>;
  evidence: Evidence;
  commentsOff: boolean | null;
  menu: FeedMenuEntry[];
  /** The quick action beside Decide while it's reported (Hide post, Remove comment). */
  quickKey: string;
  decisions: ReadonlyArray<DecisionKind>;
  /** Comments, reels and photos ask whether to tell the author; posts always do. */
  asksToTell: boolean;
};

function fromContent(item: ContentItem, can: FeedAbilities): ReviewModel {
  const isPost = item.kind === 'post';
  return {
    area: isPost ? 'posts' : 'reels',
    id: item.id,
    number: item.number,
    noun: item.kind,
    status: item.status,
    badge: CONTENT_STATUS[item.status],
    subtitle: `${contentWhere(item)}, posted ${formatFeedWhenInSentence(item.postedAt)}`,
    author: item.author,
    where: isPost ? 'Post' : 'Reel',
    postedAt: item.postedAt,
    sharedWith: item.sharedWith,
    reports: item.reports,
    report: item.report,
    decision: item.decision,
    moderation: item.moderation,
    history: item.history,
    evidence: {
      kind: item.kind,
      label: isPost ? 'Post' : contentKindLine(item),
      text: item.text,
      detail: isPost ? contentKindLine(item) : null,
    },
    commentsOff: item.commentsOff,
    menu: contentMenu(item, can),
    quickKey: 'hide',
    decisions: isPost
      ? ['removeAndPause', 'remove', 'hide', 'dismiss']
      : ['remove', 'removeAndPause', 'hide', 'dismiss'],
    asksToTell: !isPost,
  };
}

function fromComment(item: CommentItem, can: FeedAbilities): ReviewModel {
  return {
    area: 'comments',
    id: item.id,
    number: item.number,
    noun: 'comment',
    status: item.status,
    badge: COMMENT_STATUS[item.status],
    subtitle: `Comment on ${item.onOwner}’s ${item.onKind}, posted ${formatFeedWhenInSentence(item.postedAt)}`,
    author: item.author,
    where: `Comment on a ${item.onKind}`,
    postedAt: item.postedAt,
    sharedWith: null,
    reports: item.reports,
    report: item.report,
    decision: item.decision,
    moderation: item.moderation,
    history: item.history,
    evidence: { kind: 'comment', label: 'Comment', text: item.text, detail: onLine(item) },
    commentsOff: null,
    menu: commentMenu(item, can),
    quickKey: 'remove',
    decisions: ['remove', 'removeAndPause', 'dismiss'],
    asksToTell: true,
  };
}

function fromPhoto(item: PhotoItem, can: FeedAbilities, state: FeedState): ReviewModel {
  const post = postOf(item, state.content);
  return {
    area: 'photos',
    id: item.id,
    number: item.number,
    noun: 'photo',
    status: item.status,
    badge: PHOTO_STATUS[item.status],
    subtitle: `Photo in ${item.author.fullName}’s post, shared ${formatFeedWhenInSentence(item.postedAt)}`,
    author: item.author,
    where: 'Photo in a post',
    postedAt: item.postedAt,
    sharedWith: item.sharedWith,
    reports: item.reports,
    report: item.report,
    decision: item.decision,
    moderation: item.moderation,
    history: item.history,
    evidence: {
      kind: 'photo',
      label: `Photo · ${item.fileName}`,
      text: item.postText,
      detail: item.description ? `Description: “${item.description}”` : 'No description',
    },
    commentsOff: null,
    menu: photoMenu(item, can, post ? itemHref('posts', post.id) : null),
    quickKey: 'remove',
    decisions: ['remove', 'dismiss'],
    asksToTell: true,
  };
}

/** The item at /feed/<area>/<id>, or null when it doesn't exist. */
export function reviewModel(
  state: FeedState,
  area: ReviewArea,
  id: string,
  can: FeedAbilities,
): ReviewModel | null {
  if (area === 'posts' || area === 'reels') {
    const item = state.content.find(
      (candidate) => candidate.id === id && candidate.kind === (area === 'posts' ? 'post' : 'reel'),
    );
    return item ? fromContent(item, can) : null;
  }
  if (area === 'comments') {
    const item = state.comments.find((candidate) => candidate.id === id);
    return item ? fromComment(item, can) : null;
  }
  const item = state.photos.find((candidate) => candidate.id === id);
  return item ? fromPhoto(item, can, state) : null;
}

/** What was decided, or the hide or removal that settled it without a decision. */
export function outcomeOf(model: ReviewModel): { label: string; by: string; at: string } | null {
  if (model.decision) return model.decision;
  if (model.moderation) {
    return {
      label: model.status === 'hidden' ? `Hidden` : 'Removed',
      by: model.moderation.by,
      at: model.moderation.at,
    };
  }
  return null;
}
