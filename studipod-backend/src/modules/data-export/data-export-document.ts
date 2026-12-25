import { DATA_EXPORT_RULES } from './data-export.constants';

// The JSON file of Download your data: everything StudiPod holds about one candidate, and
// about other people only what that candidate could already see (their names in shared
// partnerships, sessions, conversations and groups). Never other people's emails, messages,
// private notes or reports about this candidate.

export interface PersonName {
  readonly firstName: string;
  readonly lastName: string;
}

export interface ExportRecords {
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly firstName: string;
    readonly lastName: string;
    readonly mobileNumber: string | null;
    readonly status: string;
    readonly plan: string;
    readonly emailVerifiedAt: Date | null;
    readonly passwordHash: string | null;
    readonly passwordChangedAt: Date | null;
    readonly termsAcceptedAt: Date | null;
    readonly onboardingCompletedAt: Date | null;
    readonly showOnlineStatus: boolean;
    readonly showReadReceipts: boolean;
    readonly whoCanMessage: string;
    readonly createdAt: Date;
    readonly lastActiveAt: Date | null;
  };
  readonly onboarding: {
    readonly answers: unknown;
    readonly completedSteps: readonly string[];
    readonly finishedAt: Date | null;
  } | null;
  readonly identities: ReadonlyArray<{
    readonly provider: string;
    readonly email: string;
    readonly createdAt: Date;
    readonly lastUsedAt: Date;
  }>;
  readonly notificationPreferences: ReadonlyArray<{
    readonly group: string;
    readonly email: boolean;
    readonly push: boolean;
  }>;
  readonly quietHours: {
    readonly quietStart: string | null;
    readonly quietEnd: string | null;
  } | null;
  /** Settings › Language & region; null while the account uses the defaults. */
  readonly preferences: {
    readonly language: string;
    readonly timeFormat: string;
    readonly dateFormat: string;
    readonly weekStart: string;
    readonly secondTimeZone: string | null;
    readonly cookiePreferences: boolean | null;
    readonly cookieAnalytics: boolean | null;
    readonly consentUpdatedAt: Date | null;
    readonly updatedAt: Date;
  } | null;
  /** Every cookie choice saved, oldest first. */
  readonly consentRecords: ReadonlyArray<{
    readonly preferences: boolean;
    readonly analytics: boolean;
    readonly source: string;
    readonly createdAt: Date;
  }>;
  readonly partnerships: ReadonlyArray<{
    readonly createdAt: Date;
    readonly endedAt: Date | null;
    readonly userAId: string;
    readonly userA: PersonName;
    readonly userB: PersonName;
  }>;
  readonly requestsSent: ReadonlyArray<{
    readonly examId: string;
    readonly note: string | null;
    readonly status: string;
    readonly createdAt: Date;
    readonly respondedAt: Date | null;
    readonly recipient: PersonName;
  }>;
  readonly requestsReceived: ReadonlyArray<{
    readonly examId: string;
    readonly note: string | null;
    readonly status: string;
    readonly createdAt: Date;
    readonly respondedAt: Date | null;
    readonly sender: PersonName;
  }>;
  readonly blocks: ReadonlyArray<{
    readonly source: string;
    readonly createdAt: Date;
    readonly blocked: PersonName;
  }>;
  readonly sessionSeats: ReadonlyArray<{
    readonly role: string;
    readonly response: string;
    readonly respondedAt: Date | null;
    readonly leftAt: Date | null;
    readonly session: {
      readonly id: string;
      readonly title: string;
      readonly subject: string;
      readonly examId: string;
      readonly kind: string;
      readonly status: string;
      readonly startsAt: Date;
      readonly endsAt: Date;
      readonly minutes: number;
      readonly message: string | null;
      readonly cancelledAt: Date | null;
      readonly cancelMessage: string | null;
      readonly organiser: PersonName;
      readonly participants: ReadonlyArray<{ readonly userId: string; readonly user: PersonName }>;
    };
  }>;
  readonly conversations: ReadonlyArray<{
    readonly id: string;
    readonly createdAt: Date;
    readonly userAId: string | null;
    readonly userA: PersonName | null;
    readonly userB: PersonName | null;
    readonly group: { readonly name: string } | null;
  }>;
  readonly messagesSent: ReadonlyArray<{
    readonly id: string;
    readonly conversationId: string;
    readonly body: string;
    readonly createdAt: Date;
    readonly editedAt: Date | null;
    readonly deletedAt: Date | null;
    readonly removedAt: Date | null;
    readonly replyToId: string | null;
    readonly attachment: {
      readonly fileName: string;
      readonly contentType: string;
      readonly sizeBytes: number;
    } | null;
  }>;
  readonly groupMemberships: ReadonlyArray<{
    readonly role: string;
    readonly joinedAt: Date;
    readonly group: {
      readonly id: string;
      readonly name: string;
      readonly description: string | null;
      readonly examId: string | null;
      readonly visibility: string;
      readonly status: string;
      readonly createdById: string | null;
    };
  }>;
  readonly notifications: ReadonlyArray<{
    readonly type: string;
    readonly data: unknown;
    readonly readAt: Date | null;
    readonly createdAt: Date;
  }>;
  readonly supportTickets: ReadonlyArray<{
    readonly number: number;
    readonly topic: string;
    readonly status: string;
    readonly subject: string;
    readonly message: string;
    readonly relatedSession: string | null;
    readonly createdAt: Date;
    readonly resolvedAt: Date | null;
  }>;
  readonly reportsMade: ReadonlyArray<{
    readonly reason: string;
    readonly details: string | null;
    readonly source: string;
    readonly status: string;
    readonly createdAt: Date;
    readonly reported: PersonName;
  }>;
  readonly groupReportsMade: ReadonlyArray<{
    readonly reason: string;
    readonly details: string | null;
    readonly status: string;
    readonly createdAt: Date;
    readonly group: { readonly name: string };
  }>;
  readonly resourcesAdded: ReadonlyArray<{
    readonly title: string;
    readonly description: string;
    readonly fileType: string;
    readonly sizeBytes: number;
    readonly originalFileName: string;
    readonly status: string;
    readonly downloadCount: number;
    readonly createdAt: Date;
    readonly editedAt: Date | null;
    readonly exam: { readonly name: string } | null;
    readonly category: { readonly name: string } | null;
  }>;
  readonly resourceDownloads: ReadonlyArray<{
    readonly createdAt: Date;
    readonly resource: { readonly title: string };
  }>;
  readonly resourceReportsMade: ReadonlyArray<{
    readonly reason: string;
    readonly details: string | null;
    readonly status: string;
    readonly createdAt: Date;
    readonly resource: { readonly title: string };
  }>;
  readonly appeals: ReadonlyArray<{
    readonly number: number;
    readonly message: string;
    readonly status: string;
    readonly createdAt: Date;
    readonly answeredAt: Date | null;
  }>;
  readonly deactivationRequest: {
    readonly reason: string;
    readonly details: string | null;
    readonly status: string;
    readonly requestedAt: Date;
    readonly decidedAt: Date | null;
    readonly declineMessage: string | null;
  } | null;
}

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;
const nameOf = (person: PersonName | null): string | null =>
  person ? `${person.firstName} ${person.lastName}`.trim() : null;
const lower = (value: string): string => value.toLowerCase().replace(/_/g, '-');

/** The whole file, ready for JSON.stringify. */
export function exportDocument(records: ExportRecords, now: Date): Record<string, unknown> {
  const { user } = records;
  return {
    format: 'studipod-data-export',
    version: DATA_EXPORT_RULES.formatVersion,
    createdAt: now.toISOString(),
    about:
      'Your StudiPod data: your account, profile answers, partners, sessions, the messages you sent, your groups, notifications, support tickets, resources you added and downloaded, and reports you made. Other people appear only by the name you already saw.',
    account: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      mobile: user.mobileNumber,
      status: lower(user.status),
      plan: lower(user.plan),
      emailVerifiedAt: iso(user.emailVerifiedAt),
      hasPassword: user.passwordHash !== null,
      passwordChangedAt: iso(user.passwordChangedAt),
      termsAcceptedAt: iso(user.termsAcceptedAt),
      profileFinishedAt: iso(user.onboardingCompletedAt),
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: iso(user.lastActiveAt),
    },
    signInMethods: records.identities.map((identity) => ({
      provider: lower(identity.provider),
      email: identity.email,
      connectedAt: identity.createdAt.toISOString(),
      lastUsedAt: identity.lastUsedAt.toISOString(),
    })),
    profile: records.onboarding
      ? {
          answers: records.onboarding.answers,
          completedSteps: records.onboarding.completedSteps,
          finishedAt: iso(records.onboarding.finishedAt),
        }
      : null,
    settings: {
      showOnlineStatus: user.showOnlineStatus,
      showReadReceipts: user.showReadReceipts,
      whoCanMessage: lower(user.whoCanMessage),
      notifications: records.notificationPreferences.map((pref) => ({
        group: pref.group,
        email: pref.email,
        push: pref.push,
      })),
      quietHours: records.quietHours
        ? { start: records.quietHours.quietStart, end: records.quietHours.quietEnd }
        : null,
      languageAndRegion: records.preferences
        ? {
            language: records.preferences.language,
            timeFormat: records.preferences.timeFormat,
            dateFormat: records.preferences.dateFormat,
            weekStart: records.preferences.weekStart,
            secondTimeZone: records.preferences.secondTimeZone,
            updatedAt: records.preferences.updatedAt.toISOString(),
          }
        : null,
      cookies:
        records.preferences?.cookiePreferences != null &&
        records.preferences.cookieAnalytics != null
          ? {
              essential: true,
              preferences: records.preferences.cookiePreferences,
              analytics: records.preferences.cookieAnalytics,
              savedAt: iso(records.preferences.consentUpdatedAt),
            }
          : null,
      cookieChoiceHistory: records.consentRecords.map((record) => ({
        preferences: record.preferences,
        analytics: record.analytics,
        from: lower(record.source),
        savedAt: record.createdAt.toISOString(),
      })),
    },
    partners: records.partnerships.map((partnership) => ({
      partner: nameOf(partnership.userAId === user.id ? partnership.userB : partnership.userA),
      since: partnership.createdAt.toISOString(),
      endedAt: iso(partnership.endedAt),
    })),
    partnerRequests: {
      sent: records.requestsSent.map((request) => ({
        to: nameOf(request.recipient),
        examId: request.examId,
        note: request.note,
        status: lower(request.status),
        sentAt: request.createdAt.toISOString(),
        answeredAt: iso(request.respondedAt),
      })),
      received: records.requestsReceived.map((request) => ({
        from: nameOf(request.sender),
        examId: request.examId,
        note: request.note,
        status: lower(request.status),
        receivedAt: request.createdAt.toISOString(),
        answeredAt: iso(request.respondedAt),
      })),
    },
    blockedPeople: records.blocks.map((block) => ({
      name: nameOf(block.blocked),
      from: lower(block.source),
      blockedAt: block.createdAt.toISOString(),
    })),
    sessions: records.sessionSeats.map(({ session, ...seat }) => ({
      id: session.id,
      title: session.title,
      subject: session.subject,
      examId: session.examId,
      kind: lower(session.kind),
      status: lower(session.status),
      startsAt: session.startsAt.toISOString(),
      endsAt: session.endsAt.toISOString(),
      minutes: session.minutes,
      organiser: nameOf(session.organiser),
      with: session.participants
        .filter((participant) => participant.userId !== user.id)
        .map((participant) => nameOf(participant.user)),
      message: session.message,
      cancelledAt: iso(session.cancelledAt),
      cancelMessage: session.cancelMessage,
      yourRole: lower(seat.role),
      yourAnswer: lower(seat.response),
      answeredAt: iso(seat.respondedAt),
      leftAt: iso(seat.leftAt),
    })),
    conversations: records.conversations.map((conversation) => ({
      id: conversation.id,
      startedAt: conversation.createdAt.toISOString(),
      ...(conversation.group
        ? { group: conversation.group.name }
        : {
            with: nameOf(
              conversation.userAId === user.id ? conversation.userB : conversation.userA,
            ),
          }),
    })),
    messagesSent: records.messagesSent.map((message) => ({
      id: message.id,
      conversationId: message.conversationId,
      text: message.body,
      sentAt: message.createdAt.toISOString(),
      editedAt: iso(message.editedAt),
      deletedForEveryoneAt: iso(message.deletedAt),
      removedByStudiPodAt: iso(message.removedAt),
      replyTo: message.replyToId,
      file: message.attachment
        ? {
            name: message.attachment.fileName,
            type: message.attachment.contentType,
            sizeBytes: message.attachment.sizeBytes,
          }
        : null,
    })),
    groups: records.groupMemberships.map(({ group, role, joinedAt }) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      examId: group.examId,
      visibility: lower(group.visibility),
      status: lower(group.status),
      yourRole: lower(role),
      joinedAt: joinedAt.toISOString(),
      youCreatedIt: group.createdById === user.id,
    })),
    notifications: records.notifications.map((notification) => ({
      type: notification.type,
      details: notification.data,
      readAt: iso(notification.readAt),
      createdAt: notification.createdAt.toISOString(),
    })),
    supportTickets: records.supportTickets.map((ticket) => ({
      number: ticket.number,
      topic: lower(ticket.topic),
      status: lower(ticket.status),
      subject: ticket.subject,
      message: ticket.message,
      relatedSession: ticket.relatedSession,
      sentAt: ticket.createdAt.toISOString(),
      resolvedAt: iso(ticket.resolvedAt),
    })),
    reportsMade: {
      people: records.reportsMade.map((report) => ({
        about: nameOf(report.reported),
        reason: lower(report.reason),
        details: report.details,
        from: report.source,
        status: lower(report.status),
        sentAt: report.createdAt.toISOString(),
      })),
      groups: records.groupReportsMade.map((report) => ({
        group: report.group.name,
        reason: lower(report.reason),
        details: report.details,
        status: lower(report.status),
        sentAt: report.createdAt.toISOString(),
      })),
      resources: records.resourceReportsMade.map((report) => ({
        resource: report.resource.title,
        reason: lower(report.reason),
        details: report.details,
        status: lower(report.status),
        sentAt: report.createdAt.toISOString(),
      })),
    },
    resources: {
      added: records.resourcesAdded.map((resource) => ({
        title: resource.title,
        description: resource.description,
        for: resource.exam?.name ?? resource.category?.name ?? null,
        fileType: lower(resource.fileType),
        fileName: resource.originalFileName,
        sizeBytes: resource.sizeBytes,
        status: lower(resource.status),
        downloads: resource.downloadCount,
        addedAt: resource.createdAt.toISOString(),
        editedAt: iso(resource.editedAt),
      })),
      downloads: records.resourceDownloads.map((download) => ({
        resource: download.resource.title,
        downloadedAt: download.createdAt.toISOString(),
      })),
    },
    appeals: records.appeals.map((appeal) => ({
      number: appeal.number,
      message: appeal.message,
      status: lower(appeal.status),
      sentAt: appeal.createdAt.toISOString(),
      answeredAt: iso(appeal.answeredAt),
    })),
    deactivationRequest: records.deactivationRequest
      ? {
          reason: records.deactivationRequest.reason,
          details: records.deactivationRequest.details,
          status: lower(records.deactivationRequest.status),
          requestedAt: records.deactivationRequest.requestedAt.toISOString(),
          decidedAt: iso(records.deactivationRequest.decidedAt),
          answer: records.deactivationRequest.declineMessage,
        }
      : null,
  };
}
