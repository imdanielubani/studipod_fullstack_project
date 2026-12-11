import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { RenderedEmail } from '../../email/content/render-template';
import { FIELD_LIMITS, type TemplateDefinition } from '../../email/content/template-definition';
import {
  changedFields,
  checkCopy,
  EMAIL_TEMPLATES,
  findTemplate,
  normaliseCopy,
  resolveCopy,
} from '../../email/content/template-registry';
import { EmailContentService } from '../../email/email-content.service';
import { EmailService } from '../../email/email.service';
import type { EmailAudience, EmailBrandingSettings } from '../../email/templates/brand';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_EMAILS_AUDIT as AUDIT } from './admin-emails.constants';
import { templateInvalid, templateNotFound, testNotSent } from './admin-emails.errors';

export interface EmailTemplateSummaryView {
  key: string;
  audience: EmailAudience;
  group: string;
  name: string;
  description: string;
  customised: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface EmailTemplateDetailView extends EmailTemplateSummaryView {
  variables: { name: string; label: string; sample: string }[];
  fields: {
    key: string;
    label: string;
    kind: 'line' | 'text';
    required: boolean;
    hint: string | null;
    maxLength: number;
    value: string;
    defaultValue: string;
  }[];
}

interface SavedRow {
  fields: unknown;
  updatedAt: Date;
  updatedBy: { firstName: string; lastName: string } | null;
}

const SAVED_SELECT = {
  fields: true,
  updatedAt: true,
  updatedBy: { select: { firstName: true, lastName: true } },
} as const;

function savedFields(row: SavedRow | null): Record<string, unknown> {
  const value = row?.fields;
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function fullName(person: { firstName: string; lastName: string } | null): string | null {
  return person ? `${person.firstName} ${person.lastName}`.trim() : null;
}

/** Settings › Email templates: the wording of every email, its preview and test sends. */
@Injectable()
export class AdminEmailTemplatesService {
  private readonly logger = new Logger(AdminEmailTemplatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly content: EmailContentService,
    private readonly mailer: EmailService,
    private readonly audit: AuditLogService,
  ) {}

  async list(): Promise<EmailTemplateSummaryView[]> {
    const rows = await this.prisma.emailTemplateOverride.findMany({
      select: { key: true, ...SAVED_SELECT },
    });
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return EMAIL_TEMPLATES.map((template) =>
      this.summary(template, byKey.get(template.key) ?? null),
    );
  }

  async get(key: string): Promise<EmailTemplateDetailView> {
    const template = this.template(key);
    return this.detail(template, await this.saved(key));
  }

  /** Saves edited wording. Only fields that differ from the defaults are kept. */
  async save(
    key: string,
    fields: Readonly<Record<string, string>>,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<EmailTemplateDetailView> {
    const template = this.template(key);
    const current = resolveCopy(template, savedFields(await this.saved(key)));
    const merged = { ...current, ...this.checked(template, fields) };
    const changed = changedFields(template, merged);
    if (Object.keys(changed).length === 0) {
      await this.prisma.emailTemplateOverride.deleteMany({ where: { key } });
    } else {
      await this.prisma.emailTemplateOverride.upsert({
        where: { key },
        create: { key, fields: changed, updatedById: actor.id },
        update: { fields: changed, updatedById: actor.id },
      });
    }
    this.content.invalidate();
    await this.audit.record({
      action: AUDIT.templateUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: { template: key, name: template.name, fields: Object.keys(fields) },
    });
    return this.detail(template, await this.saved(key));
  }

  /** Puts the default wording back. */
  async reset(
    key: string,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<EmailTemplateDetailView> {
    const template = this.template(key);
    const { count } = await this.prisma.emailTemplateOverride.deleteMany({ where: { key } });
    this.content.invalidate();
    if (count > 0) {
      await this.audit.record({
        action: AUDIT.templateReset,
        outcome: AuditOutcome.SUCCESS,
        administratorId: actor.id,
        email: actor.email,
        context,
        metadata: { template: key, name: template.name },
      });
    }
    return this.detail(template, null);
  }

  /** Renders the email with sample data, with unsaved wording or branding when given. */
  async preview(
    key: string,
    draft: { fields?: Readonly<Record<string, string>>; branding?: EmailBrandingSettings },
  ): Promise<RenderedEmail> {
    const template = this.template(key);
    const fields = draft.fields ? await this.draftCopy(template, draft.fields) : undefined;
    return this.content.preview(template, {
      ...(fields ? { fields } : {}),
      ...(draft.branding ? { branding: draft.branding } : {}),
    });
  }

  /** Sends the email with sample data to the administrator who asked. */
  async sendTest(
    key: string,
    fields: Readonly<Record<string, string>> | undefined,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<{ sentTo: string }> {
    const template = this.template(key);
    const draft = fields ? await this.draftCopy(template, fields) : undefined;
    const email = await this.content.preview(template, draft ? { fields: draft } : {});
    try {
      await this.mailer.send({
        to: actor.email,
        subject: `[Test] ${email.subject}`,
        html: email.html,
        text: email.text,
      });
    } catch (error: unknown) {
      this.logger.error(`Test email ${key} could not be sent: ${String(error)}`);
      throw testNotSent();
    }
    await this.audit.record({
      action: AUDIT.testSent,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: { template: key, name: template.name },
    });
    return { sentTo: actor.email };
  }

  private template(key: string): TemplateDefinition {
    const template = findTemplate(key);
    if (!template) throw templateNotFound();
    return template;
  }

  /** Checks and tidies edited fields; throws EMAIL_TEMPLATE_INVALID for the first problem. */
  private checked(
    template: TemplateDefinition,
    fields: Readonly<Record<string, string>>,
  ): Record<string, string> {
    const normalised = normaliseCopy(template, fields);
    const problem = checkCopy(template, normalised);
    if (problem) throw templateInvalid(problem);
    return normalised;
  }

  /** Saved wording with the unsaved edits on top. */
  private async draftCopy(
    template: TemplateDefinition,
    fields: Readonly<Record<string, string>>,
  ): Promise<Record<string, string>> {
    const saved = resolveCopy(template, savedFields(await this.saved(template.key)));
    return { ...saved, ...this.checked(template, fields) };
  }

  private saved(key: string): Promise<SavedRow | null> {
    return this.prisma.emailTemplateOverride.findUnique({ where: { key }, select: SAVED_SELECT });
  }

  private summary(template: TemplateDefinition, row: SavedRow | null): EmailTemplateSummaryView {
    const customised =
      Object.keys(changedFields(template, resolveCopy(template, savedFields(row)))).length > 0;
    return {
      key: template.key,
      audience: template.audience,
      group: template.group,
      name: template.name,
      description: template.description,
      customised,
      updatedAt: customised && row ? row.updatedAt.toISOString() : null,
      updatedBy: customised && row ? fullName(row.updatedBy) : null,
    };
  }

  private detail(template: TemplateDefinition, row: SavedRow | null): EmailTemplateDetailView {
    const copy = resolveCopy(template, savedFields(row));
    return {
      ...this.summary(template, row),
      variables: template.variables.map(({ name, label, sample }) => ({ name, label, sample })),
      fields: template.fields.map((field) => ({
        key: field.key,
        label: field.label,
        kind: field.kind,
        required: field.required,
        hint: field.hint,
        maxLength: FIELD_LIMITS[field.kind],
        value: copy[field.key] ?? field.defaultValue,
        defaultValue: field.defaultValue,
      })),
    };
  }
}
