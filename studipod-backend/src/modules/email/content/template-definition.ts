import type { EmailAudience } from '../templates/brand';
import type { EmailBlock, EmailDocument } from '../templates/email-layout';

// How an editable email is described. Each template lists the words an
// administrator can change (fields), the placeholders those words may use
// (variables, written {{name}}) and how the words become blocks. Codes, links
// and detail rows always come from the code, so an edit can't remove them.

export type FieldKind = 'line' | 'text';

export const FIELD_LIMITS: Record<FieldKind, number> = { line: 200, text: 2000 };

export interface FieldDefinition {
  readonly key: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly defaultValue: string;
  /** Required fields can't be saved empty. Optional ones are left out when empty. */
  readonly required: boolean;
  readonly hint: string | null;
}

export interface VariableDefinition {
  readonly name: string;
  readonly label: string;
  readonly sample: string;
}

export type TemplateGroup =
  | 'Sign-up and sign-in'
  | 'Your account'
  | 'Catalogue requests'
  | 'Sign-in and security'
  | 'Alerts for Super Admins'
  | 'Changes to candidate accounts'
  | 'Safety and moderation'
  | 'Messages and sessions'
  | 'Partners'
  | 'Reminders'
  | 'Announcements'
  | 'Study groups'
  | 'Updates';

/** The finished words of one email: the subject plus what the layout shows. */
export interface ComposedCopy extends EmailDocument {
  readonly subject: string;
}

export type TemplateData = Readonly<Record<string, string>>;
export type Copy = Readonly<Record<string, string>>;

export interface TemplateDefinition {
  readonly key: string;
  readonly audience: EmailAudience;
  readonly group: TemplateGroup;
  readonly name: string;
  /** When it is sent, in a sentence. */
  readonly description: string;
  readonly variables: readonly VariableDefinition[];
  readonly fields: readonly FieldDefinition[];
  /** Sample values for previews and test emails: every variable plus any extra data. */
  readonly sample: TemplateData;
  /** Builds the email from filled-in words (copy) and the data it was sent with. */
  readonly build: (copy: Copy, data: TemplateData) => ComposedCopy;
}

export const line = (
  key: string,
  label: string,
  defaultValue: string,
  options: { required?: boolean; hint?: string } = {},
): FieldDefinition => ({
  key,
  label,
  kind: 'line',
  defaultValue,
  required: options.required ?? false,
  hint: options.hint ?? null,
});

export const text = (
  key: string,
  label: string,
  defaultValue: string,
  options: { required?: boolean; hint?: string } = {},
): FieldDefinition => ({
  key,
  label,
  kind: 'text',
  defaultValue,
  required: options.required ?? false,
  hint: options.hint ?? null,
});

export const variable = (name: string, label: string, sample: string): VariableDefinition => ({
  name,
  label,
  sample,
});

/** Fields almost every email has, in the order the editor shows them. */
export const common = {
  subject: (value: string) => line('subject', 'Subject', value, { required: true }),
  preview: (value: string) =>
    line('preview', 'Inbox preview', value, {
      hint: 'Shown after the subject in most inboxes.',
    }),
  eyebrow: (value: string) =>
    line('eyebrow', 'Label', value, {
      hint: 'Small label above the heading. Leave empty to hide it.',
    }),
  heading: (value: string) => line('heading', 'Heading', value, { required: true }),
  greeting: () => line('greeting', 'Greeting', 'Hi {{firstName}},'),
  reason: (value: string) =>
    text('reason', 'Footer note', value, { hint: 'Why they got this email.' }),
} as const;

/** Splits text on blank lines into paragraphs; empty text gives none. */
export function paragraphs(value: string, type: 'paragraph' | 'note' = 'paragraph'): EmailBlock[] {
  return value
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => ({ type, text: part }));
}

/** A notice block, or nothing when both parts are empty. */
export function notice(title: string, body: string): EmailBlock[] {
  return title.trim() || body.trim()
    ? [{ type: 'notice', title: title.trim(), text: body.trim() }]
    : [];
}

/** A button, or nothing when the label is empty. */
export function button(label: string, href: string | undefined): EmailBlock[] {
  return label.trim() && href ? [{ type: 'button', label: label.trim(), href }] : [];
}

/** The parts every email shares, taken from the common fields. */
export function frame(copy: Copy): Omit<ComposedCopy, 'blocks'> {
  return {
    subject: copy.subject ?? '',
    preview: copy.preview || copy.heading || '',
    eyebrow: copy.eyebrow ?? '',
    heading: copy.heading ?? '',
    reason: copy.reason ?? '',
  };
}
