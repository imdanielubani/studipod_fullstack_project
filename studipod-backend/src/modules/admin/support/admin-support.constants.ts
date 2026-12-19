import { SUPPORT_STATUSES } from '../../support/support-tickets';

/** Status tabs of Support › Tickets. */
export const ADMIN_TICKET_FILTERS = ['all', ...SUPPORT_STATUSES] as const;
export type AdminTicketFilter = (typeof ADMIN_TICKET_FILTERS)[number];

export const ADMIN_SUPPORT_RULES = {
  pageSize: 20,
  maxPage: 500,
  searchMaxLength: 100,
  historyLimit: 100,
} as const;

export const ADMIN_SUPPORT_ERROR_CODES = {
  /** The person chosen isn't an active administrator who can answer tickets. */
  invalidAssignee: 'admin_support.invalid_assignee',
} as const;

/** Audit log actions; the dashboard's Activity log names them "Replied to ticket TCK-1042"… */
export const ADMIN_SUPPORT_AUDIT = {
  replied: 'admin.support.replied',
  noteAdded: 'admin.support.note_added',
  assigned: 'admin.support.assigned',
  unassigned: 'admin.support.unassigned',
  statusChanged: 'admin.support.status_changed',
  priorityChanged: 'admin.support.priority_changed',
  topicChanged: 'admin.support.topic_changed',
} as const;
