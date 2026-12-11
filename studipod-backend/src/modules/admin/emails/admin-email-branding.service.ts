import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { EmailBranding as BrandingRow } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AUDIENCE_TO_DB,
  EmailContentService,
  settingsFromRow,
} from '../../email/email-content.service';
import {
  EMAIL_AUDIENCES,
  type EmailAudience,
  type EmailBrandingSettings,
  type EmailColors,
  type EmailContact,
  type EmailSocialLink,
} from '../../email/templates/brand';
import {
  EMAIL_IMAGE_RULES,
  processEmailImage,
  type EmailImageKind,
} from '../../file-storage/email-image';
import { readUploadedFile } from '../../file-storage/read-uploaded-file';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_EMAILS_AUDIT as AUDIT, EMAIL_IMAGE_FIELD } from './admin-emails.constants';
import {
  audienceNotFound,
  imageInvalid,
  imageMissing,
  imageTooLarge,
  storageUnavailable,
} from './admin-emails.errors';

export interface EmailBrandingView {
  audience: EmailAudience;
  colors: EmailColors;
  showBanner: boolean;
  logo: { url: string; custom: boolean };
  banner: { url: string; custom: boolean };
  contact: EmailContact;
  socials: EmailSocialLink[];
  footerText: string;
  customised: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

type RowWithEditor = BrandingRow & { updatedBy: { firstName: string; lastName: string } | null };

/** The checked audience from the URL, or 404. */
export function parseAudience(value: string): EmailAudience {
  if (!EMAIL_AUDIENCES.includes(value as EmailAudience)) throw audienceNotFound();
  return value as EmailAudience;
}

/** Rejects two links for the same platform (the dashboard offers each platform once). */
function checkSocials(socials: readonly EmailSocialLink[]): void {
  const platforms = socials.map((social) => social.platform);
  if (new Set(platforms).size !== platforms.length) {
    throw new ApiException({
      status: HttpStatus.BAD_REQUEST,
      code: COMMON_ERROR_CODES.validationFailed,
      message: 'Add each social network once.',
      details: [{ field: 'socials', issue: 'unique' }],
    });
  }
}

function settingsData(settings: EmailBrandingSettings) {
  return {
    pageColor: settings.colors.page,
    headerColor: settings.colors.header,
    bannerColor: settings.colors.banner,
    accentColor: settings.colors.accent,
    footerColor: settings.colors.footer,
    showBanner: settings.showBanner,
    contactHeading: settings.contact.heading,
    supportEmail: settings.contact.supportEmail,
    phoneLabel: settings.contact.phoneLabel,
    phone: settings.contact.phone,
    buttonLabel: settings.contact.buttonLabel,
    buttonUrl: settings.contact.buttonUrl,
    socials: settings.socials.map(({ platform, url }) => ({ platform, url })),
    footerText: settings.footerText,
  };
}

/** Settings › Email templates › Branding: colours, logo, banner, help card and footer. */
@Injectable()
export class AdminEmailBrandingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: EmailContentService,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
  ) {}

  async get(audience: EmailAudience): Promise<EmailBrandingView> {
    return this.view(audience, await this.row(audience));
  }

  async save(
    audience: EmailAudience,
    settings: EmailBrandingSettings,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<EmailBrandingView> {
    checkSocials(settings.socials);
    const data = settingsData(settings);
    await this.prisma.emailBranding.upsert({
      where: { audience: AUDIENCE_TO_DB[audience] },
      create: { audience: AUDIENCE_TO_DB[audience], ...data, updatedById: actor.id },
      update: { ...data, updatedById: actor.id },
    });
    this.content.invalidate();
    await this.audit.record({
      action: AUDIT.brandingUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: { audience },
    });
    return this.get(audience);
  }

  /** Stores a new logo or banner (checked and re-encoded) and removes the one it replaced. */
  async upload(
    audience: EmailAudience,
    kind: EmailImageKind,
    request: FastifyRequest,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<EmailBrandingView> {
    if (!this.storage.isConfigured()) throw storageUnavailable();
    const upload = await readUploadedFile(request, EMAIL_IMAGE_FIELD, EMAIL_IMAGE_RULES.maxBytes);
    if (upload.kind === 'too-large') throw imageTooLarge(EMAIL_IMAGE_RULES.maxBytes);
    if (upload.kind === 'missing') throw imageMissing();
    const image = await processEmailImage(upload.body, kind);
    if (!image.ok) {
      const { minWidth, minHeight } = EMAIL_IMAGE_RULES[kind];
      throw imageInvalid(image.problem, { minWidth, minHeight });
    }

    const key = `email/${audience}/${kind}-${randomUUID()}.${image.extension}`;
    await this.storage.putPublicObject({
      key,
      body: image.body,
      contentType: image.contentType,
      cacheControl: IMAGE_CACHE_CONTROL,
    });
    let previous: string | null;
    try {
      previous = await this.replaceImage(audience, kind, key, image, actor.id);
    } catch (error: unknown) {
      // Nothing points at the new object: remove it rather than leave it public.
      await this.storage.deletePublicObjectSafely(key);
      throw error;
    }
    if (previous) await this.storage.deletePublicObjectSafely(previous);
    this.content.invalidate();
    await this.audit.record({
      action: kind === 'logo' ? AUDIT.logoUpdated : AUDIT.bannerUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: { audience },
    });
    return this.get(audience);
  }

  /** Goes back to the default logo or banner. Removing when there is none changes nothing. */
  async removeImage(
    audience: EmailAudience,
    kind: EmailImageKind,
    actor: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<EmailBrandingView> {
    const previous = await this.replaceImage(audience, kind, null, null, actor.id);
    if (previous) {
      await this.storage.deletePublicObjectSafely(previous);
      this.content.invalidate();
      await this.audit.record({
        action: kind === 'logo' ? AUDIT.logoRemoved : AUDIT.bannerRemoved,
        outcome: AuditOutcome.SUCCESS,
        administratorId: actor.id,
        email: actor.email,
        context,
        metadata: { audience },
      });
    }
    return this.get(audience);
  }

  /**
   * Swaps the stored image key and returns the one it replaced. The row is
   * created with the defaults when missing and locked, so two uploads at once
   * can't both think they replaced the same image.
   */
  private replaceImage(
    audience: EmailAudience,
    kind: EmailImageKind,
    key: string | null,
    size: { width: number; height: number } | null,
    actorId: string,
  ): Promise<string | null> {
    const db = AUDIENCE_TO_DB[audience];
    return this.prisma.$transaction(async (tx) => {
      await tx.emailBranding.upsert({
        where: { audience: db },
        create: { audience: db, ...settingsData(this.content.defaults(audience)) },
        update: {},
      });
      const [row] = await tx.$queryRaw<{ logo_key: string | null; banner_key: string | null }[]>`
        SELECT logo_key, banner_key FROM email_branding
        WHERE audience = ${db}::"EmailAudience" FOR UPDATE`;
      const previous = (kind === 'logo' ? row?.logo_key : row?.banner_key) ?? null;
      if (previous === key) return null;
      await tx.emailBranding.update({
        where: { audience: db },
        data:
          kind === 'logo'
            ? {
                logoKey: key,
                logoWidth: size?.width ?? null,
                logoHeight: size?.height ?? null,
                updatedById: actorId,
              }
            : { bannerKey: key, updatedById: actorId },
      });
      return previous;
    });
  }

  private row(audience: EmailAudience): Promise<RowWithEditor | null> {
    return this.prisma.emailBranding.findUnique({
      where: { audience: AUDIENCE_TO_DB[audience] },
      include: { updatedBy: { select: { firstName: true, lastName: true } } },
    });
  }

  private view(audience: EmailAudience, row: RowWithEditor | null): EmailBrandingView {
    const settings = row ? settingsFromRow(row) : this.content.defaults(audience);
    const defaults = this.content.defaultImages(audience);
    const logo = this.content.imageUrl(row?.logoKey ?? null);
    const banner = this.content.imageUrl(row?.bannerKey ?? null);
    return {
      audience,
      colors: settings.colors,
      showBanner: settings.showBanner,
      logo: { url: logo ?? defaults.logoUrl, custom: logo !== null },
      banner: { url: banner ?? defaults.bannerUrl, custom: banner !== null },
      contact: settings.contact,
      socials: [...settings.socials],
      footerText: settings.footerText,
      customised: row !== null,
      updatedAt: row ? row.updatedAt.toISOString() : null,
      updatedBy: row?.updatedBy ? `${row.updatedBy.firstName} ${row.updatedBy.lastName}` : null,
    };
  }
}
