import { ACCOUNT_SETTINGS_TEMPLATES } from './account-settings-templates';
import { BILLING_EMAIL_TEMPLATES } from './billing-email-templates';
import { CALENDAR_EMAIL_TEMPLATES } from './calendar-email-templates';
import { CANDIDATE_TEMPLATES } from './candidate-templates';
import { EVENT_EMAIL_TEMPLATES } from './event-email-templates';
import { FEED_EMAIL_TEMPLATES } from './feed-email-templates';
import { NOTIFICATION_EMAIL_TEMPLATES } from './notification-email-templates';
import { RESOURCE_EMAIL_TEMPLATES } from './resource-email-templates';
import { SCHEDULED_EMAIL_TEMPLATES } from './scheduled-email-templates';
import { STAFF_TEMPLATES } from './staff-templates';
import { SUPPORT_EMAIL_TEMPLATES } from './support-email-templates';
import {
  FIELD_LIMITS,
  type Copy,
  type TemplateData,
  type TemplateDefinition,
} from './template-definition';

/** Every editable email, candidates first, in the order the dashboard lists them. */
export const EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  ...CANDIDATE_TEMPLATES,
  ...ACCOUNT_SETTINGS_TEMPLATES,
  ...NOTIFICATION_EMAIL_TEMPLATES,
  ...SCHEDULED_EMAIL_TEMPLATES,
  ...EVENT_EMAIL_TEMPLATES,
  ...FEED_EMAIL_TEMPLATES,
  ...SUPPORT_EMAIL_TEMPLATES,
  ...CALENDAR_EMAIL_TEMPLATES,
  ...RESOURCE_EMAIL_TEMPLATES,
  ...BILLING_EMAIL_TEMPLATES,
  ...STAFF_TEMPLATES,
];

const BY_KEY = new Map(EMAIL_TEMPLATES.map((template) => [template.key, template]));

export type EmailTemplateKey =
  | 'candidate.verify-email'
  | 'candidate.verify-email-reminder'
  | 'candidate.account-verified'
  | 'candidate.password-reset'
  | 'candidate.password-changed'
  | 'candidate.deactivation-requested'
  | 'candidate.deactivation-declined'
  | 'candidate.account-closed'
  | 'candidate.account-reopened'
  | 'candidate.account-reactivated'
  | 'candidate.account-blocked'
  | 'candidate.account-unblocked'
  | 'candidate.email-change-confirm'
  | 'candidate.email-change-notice'
  | 'candidate.sign-in-method-added'
  | 'candidate.two-step-on'
  | 'candidate.two-step-off'
  | 'candidate.two-step-reset'
  | 'candidate.recovery-codes-regenerated'
  | 'candidate.recovery-code-used'
  | 'candidate.data-export-ready'
  | 'candidate.request-added'
  | 'candidate.request-matched'
  | 'candidate.request-declined'
  | 'candidate.moderation-warning'
  | 'candidate.moderation-restricted'
  | 'candidate.moderation-suspended'
  | 'candidate.moderation-blocked'
  | 'candidate.report-reviewed'
  | 'candidate.appeal-answered'
  | 'candidate.new-message'
  | 'candidate.session-request'
  | 'candidate.session-booked'
  | 'candidate.session-moved'
  | 'candidate.session-cancelled'
  | 'candidate.session-declined'
  | 'candidate.session-reminder'
  | 'candidate.session-missed'
  | 'candidate.come-back'
  | 'candidate.exam-day'
  | 'candidate.partner-request'
  | 'candidate.partner-accepted'
  | 'candidate.announcement'
  | 'candidate.group-removed'
  | 'candidate.group-owner'
  | 'candidate.group-deleted'
  | 'candidate.group-digest'
  | 'candidate.partner-request-expiring'
  | 'candidate.finish-setup'
  | 'candidate.exam-countdown'
  | 'candidate.availability-nudge'
  | 'candidate.new-people'
  | 'candidate.weekly-summary'
  | 'candidate.feed-removed'
  | 'candidate.feed-posting-paused'
  | 'candidate.feed-pause-changed'
  | 'candidate.feed-posting-restored'
  | 'candidate.feed-collection-removed'
  | 'candidate.support-reply'
  | 'candidate.calendar-sync-stopped'
  | 'candidate.new-resource'
  | 'candidate.payment-failed'
  | 'candidate.payment-receipt'
  | 'candidate.subscription-ended'
  | 'staff.sign-in-code'
  | 'staff.password-reset'
  | 'staff.account-setup'
  | 'staff.password-changed'
  | 'staff.account-locked'
  | 'staff.access-request'
  | 'staff.sign-in-reported'
  | 'staff.action-code'
  | 'staff.messages-opened';

export function findTemplate(key: string): TemplateDefinition | undefined {
  return BY_KEY.get(key);
}

export function getTemplate(key: EmailTemplateKey): TemplateDefinition {
  const template = BY_KEY.get(key);
  if (!template) throw new Error(`Unknown email template ${key}`);
  return template;
}

const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;

/** The placeholder names used in a piece of text, in order, without repeats. */
export function placeholdersIn(value: string): string[] {
  return [...new Set([...value.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ''))];
}

/**
 * Replaces {{name}} with the value. Values are plain text: React escapes them
 * when the HTML is rendered, so a name can't inject markup.
 */
export function fillPlaceholders(value: string, data: TemplateData): string {
  return value.replace(PLACEHOLDER, (whole, name: string) => data[name] ?? whole);
}

export type CopyProblem =
  | { readonly field: string; readonly problem: 'UNKNOWN_FIELD' }
  | { readonly field: string; readonly problem: 'REQUIRED' }
  | { readonly field: string; readonly problem: 'TOO_LONG'; readonly maxLength: number }
  | { readonly field: string; readonly problem: 'UNKNOWN_VARIABLE'; readonly variable: string };

/** The first thing wrong with edited words, or null when they can be saved. */
export function checkCopy(
  template: TemplateDefinition,
  fields: Readonly<Record<string, string>>,
): CopyProblem | null {
  const known = new Map(template.fields.map((field) => [field.key, field]));
  const variables = new Set(template.variables.map((v) => v.name));
  for (const [key, value] of Object.entries(fields)) {
    const field = known.get(key);
    if (!field) return { field: key, problem: 'UNKNOWN_FIELD' };
    if (field.required && !value.trim()) return { field: key, problem: 'REQUIRED' };
    const maxLength = FIELD_LIMITS[field.kind];
    if (value.length > maxLength) return { field: key, problem: 'TOO_LONG', maxLength };
    const unknown = placeholdersIn(value).find((name) => !variables.has(name));
    if (unknown) return { field: key, problem: 'UNKNOWN_VARIABLE', variable: unknown };
  }
  return null;
}

/** Normalises edited words: line breaks unified, single-line fields kept on one line, trimmed. */
export function normaliseCopy(
  template: TemplateDefinition,
  fields: Readonly<Record<string, string>>,
): Record<string, string> {
  const kinds = new Map(template.fields.map((field) => [field.key, field.kind]));
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    const unified = value.replace(/\r\n?/g, '\n');
    result[key] = (kinds.get(key) === 'line' ? unified.replace(/\s*\n\s*/g, ' ') : unified).trim();
  }
  return result;
}

/** Only the fields that differ from the defaults, so later default changes still apply. */
export function changedFields(
  template: TemplateDefinition,
  fields: Readonly<Record<string, string>>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of template.fields) {
    const value = fields[field.key];
    if (value !== undefined && value !== field.defaultValue) result[field.key] = value;
  }
  return result;
}

/** Saved changes over the defaults. Saved fields the template no longer has are ignored. */
export function resolveCopy(
  template: TemplateDefinition,
  saved: Readonly<Record<string, unknown>>,
): Copy {
  const copy: Record<string, string> = {};
  for (const field of template.fields) {
    const value = saved[field.key];
    copy[field.key] = typeof value === 'string' ? value : field.defaultValue;
  }
  return copy;
}

/** Fills every field's placeholders with the data the email is sent with. */
export function fillCopy(copy: Copy, data: TemplateData): Copy {
  const filled: Record<string, string> = {};
  for (const [key, value] of Object.entries(copy)) filled[key] = fillPlaceholders(value, data);
  return filled;
}
