import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import { formatClockAt } from '../email/content/format';
import { GROUPED_NOTICE_KEYS } from './event-notification-catalogue';
import { billingFields } from './billing-notification-catalogue';
import { feedFields, loadFeedLookups, type FeedLookups } from './feed-notice-fields';
import { hrefFor, messagePreview, type NotificationData } from './notification-catalogue';
import { NOTIFICATION_RULES } from './notifications.constants';
import {
  loadResourceLookups,
  resourceFields,
  type ResourceLookups,
} from './resource-notice-fields';
import {
  loadScheduledLookups,
  scheduledFields,
  type ScheduledLookups,
} from './scheduled-notice-fields';

/** One notification to put into words: its key, who gets it and the ids it carries. */
export interface ContentItem {
  readonly key: string;
  readonly userId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface Person {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly photoKey: string | null;
  readonly status: string;
}

interface SessionFacts {
  readonly title: string;
  readonly startsAt: Date;
  readonly pendingStartsAt: Date | null;
  readonly minutes: number;
}

interface MessageFacts {
  readonly body: string;
  readonly removedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly attachment: { readonly kind: string; readonly fileName: string } | null;
  /** A Feed post or reel sent to the chat. */
  readonly sharedPostId?: string | null;
  /** A candidate's profile sent to the chat. */
  readonly sharedProfileId?: string | null;
  /** A study partner's story it replies to. */
  readonly storyId?: string | null;
}

/** Everything the items of one page (or one delivery) refer to, loaded together. */
export interface ContentLookups {
  readonly people: ReadonlyMap<string, Person>;
  readonly sessions: ReadonlyMap<string, SessionFacts>;
  readonly messages: ReadonlyMap<string, MessageFacts>;
  readonly timeZones: ReadonlyMap<string, string | null>;
  /** Study group names by id. */
  readonly groups?: ReadonlyMap<string, string>;
  /** Administrator announcements by id: their title and message. */
  readonly announcements?: ReadonlyMap<string, { readonly title: string; readonly body: string }>;
  /** Exam and exam-request names for scheduled reminders and digests. */
  readonly scheduled?: ScheduledLookups;
  /** Feed Activity entries and pauses on posting that feed notices refer to. */
  readonly feed?: FeedLookups;
  /** Resource library titles and exam names for resource notices. */
  readonly resources?: ResourceLookups;
}

const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  photoKey: true,
  status: true,
} as const;

export const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function fullNameOf(person: { firstName: string; lastName: string }): string {
  return [person.firstName.trim(), person.lastName.trim()].filter(Boolean).join(' ');
}

/** "Tue 14 Sep, 6:00 PM" in the person's time zone (UTC when unknown). */
export function formatSessionTime(at: Date, timeZone: string | null): string {
  const day = (zone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(at);
  let zone = timeZone ?? 'UTC';
  try {
    day(zone);
  } catch {
    zone = 'UTC';
  }
  return `${day(zone).replace(',', '')}, ${formatClockAt(at, zone)}`;
}

/**
 * Turns the ids a notification carries into the words its template needs: the person's
 * first name, the partner's full name, the session title and time (in the reader's time
 * zone), a message preview (never for a removed message), the count and the link.
 */
@Injectable()
export class NotificationContentService {
  private readonly webappUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
  ) {
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  async load(items: readonly ContentItem[]): Promise<ContentLookups> {
    const people = new Set<string>();
    const sessions = new Set<string>();
    const messages = new Set<string>();
    const groups = new Set<string>();
    const announcements = new Set<string>();
    for (const item of items) {
      const announcementId = str(item.data.announcementId);
      if (announcementId) announcements.add(announcementId);
      const groupId = str(item.data.groupId);
      if (groupId) groups.add(groupId);
      people.add(item.userId);
      const actorId = str(item.data.actorId);
      if (actorId) people.add(actorId);
      const sessionId = str(item.data.sessionId);
      if (sessionId) sessions.add(sessionId);
      const messageId = str(item.data.messageId);
      if (messageId) messages.add(messageId);
    }
    const readers = [...new Set(items.map((item) => item.userId))];
    const [personRows, sessionRows, messageRows, onboarding, groupRows, announcementRows] =
      await Promise.all([
        this.prisma.user.findMany({ where: { id: { in: [...people] } }, select: PERSON_SELECT }),
        sessions.size === 0
          ? Promise.resolve([])
          : this.prisma.studySession.findMany({
              where: { id: { in: [...sessions] } },
              select: {
                id: true,
                title: true,
                startsAt: true,
                pendingStartsAt: true,
                minutes: true,
              },
            }),
        messages.size === 0
          ? Promise.resolve([])
          : this.prisma.message.findMany({
              where: { id: { in: [...messages] } },
              select: {
                id: true,
                body: true,
                removedAt: true,
                deletedAt: true,
                attachment: { select: { kind: true, fileName: true } },
                sharedPostId: true,
                sharedProfileId: true,
                storyId: true,
              },
            }),
        this.prisma.candidateOnboarding.findMany({
          where: { userId: { in: readers } },
          select: { userId: true, answers: true },
        }),
        groups.size === 0
          ? Promise.resolve([])
          : this.prisma.studyGroup.findMany({
              where: { id: { in: [...groups] } },
              select: { id: true, name: true },
            }),
        announcements.size === 0
          ? Promise.resolve([])
          : this.prisma.announcement.findMany({
              where: { id: { in: [...announcements] } },
              select: { id: true, title: true, body: true },
            }),
      ]);
    return {
      people: new Map(personRows.map((row) => [row.id, row])),
      sessions: new Map(sessionRows.map((row) => [row.id, row])),
      messages: new Map(messageRows.map((row) => [row.id, row])),
      timeZones: new Map(onboarding.map((row) => [row.userId, timeZoneOf(row.answers)])),
      groups: new Map(groupRows.map((row) => [row.id, row.name])),
      announcements: new Map(announcementRows.map((row) => [row.id, row])),
      scheduled: await loadScheduledLookups(this.prisma, items),
      feed: await loadFeedLookups(this.prisma, items),
      resources: await loadResourceLookups(this.prisma, items),
    };
  }

  /** The template fields for one item, and who it is about (null for StudiPod). */
  fields(
    item: ContentItem,
    lookups: ContentLookups,
  ): { data: NotificationData; actor: Person | null } {
    const reader = lookups.people.get(item.userId);
    const actorId = str(item.data.actorId);
    const actor = actorId ? (lookups.people.get(actorId) ?? null) : null;
    const timeZone = lookups.timeZones.get(item.userId) ?? null;
    const data: Record<string, string> = {
      firstName: reader?.firstName.trim() ?? '',
      partnerName: actor ? fullNameOf(actor) : 'StudiPod',
      link: `${this.webappUrl}${hrefFor(item.key, item.data)}`,
    };
    const sessionId = str(item.data.sessionId);
    const session = sessionId ? lookups.sessions.get(sessionId) : undefined;
    if (session) {
      data.sessionTitle = session.title;
      data.sessionTime = formatSessionTime(
        item.key === 'session.moved' && session.pendingStartsAt
          ? session.pendingStartsAt
          : session.startsAt,
        timeZone,
      );
      data.sessionLength = `${session.minutes} minutes`;
    }
    const messageId = str(item.data.messageId);
    const message = messageId ? lookups.messages.get(messageId) : undefined;
    if (message) {
      // Removed by StudiPod or deleted for everyone: the words aren't repeated anywhere.
      data.messagePreview =
        message.removedAt || message.deletedAt
          ? ''
          : messagePreview(previewText(message), NOTIFICATION_RULES.messagePreviewMax);
    }
    const groupId = str(item.data.groupId);
    const groupName = groupId ? lookups.groups?.get(groupId) : undefined;
    if (groupName) data.groupName = groupName;
    const announcementId = str(item.data.announcementId);
    const announcement = announcementId ? lookups.announcements?.get(announcementId) : undefined;
    if (announcement) {
      data.announcementTitle = announcement.title;
      data.announcementBody = announcement.body;
    }
    const count = item.data.count;
    if (typeof count === 'number' || typeof count === 'string') data.count = String(count);
    const reaction = str(item.data.reaction);
    if (reaction) data.reaction = reaction;
    // Grouped notices name the latest person and how many others: "Sarah Okafor and 2 others".
    const others = Number(count ?? 1) - 1;
    if (actor && GROUPED_NOTICE_KEYS.has(item.key) && others > 0) {
      data.partnerName = `${data.partnerName} and ${others} ${others === 1 ? 'other' : 'others'}`;
    }
    Object.assign(data, scheduledFields(item.key, item.data, lookups.scheduled));
    Object.assign(data, feedFields(item.key, item.data, lookups.feed, timeZone));
    Object.assign(data, resourceFields(item, lookups.resources));
    Object.assign(data, billingFields(item.key, item.data));
    return { data, actor };
  }

  /** The person's time zone from their profile, or null. */
  async timeZone(userId: string): Promise<string | null> {
    const row = await this.prisma.candidateOnboarding.findUnique({
      where: { userId },
      select: { answers: true },
    });
    return row ? timeZoneOf(row.answers) : null;
  }
}

/**
 * A file's caption, else "Sent a photo" or "Sent a PDF: notes.pdf"; without a note, a shared
 * post's "Shared a post" and a shared profile's "Shared a profile". A reply to the reader's
 * story reads "Replied to your story: <text>".
 */
export function previewText(
  message: Pick<
    MessageFacts,
    'body' | 'attachment' | 'sharedPostId' | 'sharedProfileId' | 'storyId'
  >,
): string {
  if (message.storyId) return `Replied to your story: ${message.body.trim()}`;
  if (!message.body.trim() && message.sharedPostId) return 'Shared a post';
  if (!message.body.trim() && message.sharedProfileId) return 'Shared a profile';
  if (message.body.trim() || !message.attachment) return message.body;
  return message.attachment.kind === 'image'
    ? 'Sent a photo'
    : `Sent a PDF: ${message.attachment.fileName}`;
}

export function timeZoneOf(answers: unknown): string | null {
  if (!answers || typeof answers !== 'object') return null;
  const location = (answers as { location?: { timezone?: unknown } }).location;
  return typeof location?.timezone === 'string' && location.timezone ? location.timezone : null;
}
