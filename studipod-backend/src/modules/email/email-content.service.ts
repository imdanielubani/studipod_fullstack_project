import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { emailConfig } from '../../config/email.config';
import { PrismaService } from '../../database/prisma.service';
import type { EmailBranding as BrandingRow } from '../../database/prisma/generated/client';
import { EmailAudience as AudienceEnum } from '../../database/prisma/generated/enums';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { defaultBranding } from './content/branding-defaults';
import { renderTemplate, type RenderedEmail } from './content/render-template';
import type { TemplateData, TemplateDefinition } from './content/template-definition';
import { getTemplate, resolveCopy, type EmailTemplateKey } from './content/template-registry';
import type { EmailMessage } from './email.service';
import {
  SOCIAL_PLATFORMS,
  type EmailAudience,
  type EmailBrand,
  type EmailBrandingSettings,
  type EmailSocialLink,
  type SocialPlatform,
} from './templates/brand';

/** How long saved branding and wording are reused before reading them again. */
const CACHE_MS = 60_000;
const DEFAULT_LOGO = { width: 1470, height: 261 };

export const AUDIENCE_TO_DB: Record<EmailAudience, AudienceEnum> = {
  candidate: AudienceEnum.CANDIDATE,
  staff: AudienceEnum.STAFF,
};

interface Cached<T> {
  readonly value: T;
  readonly at: number;
}

/** Reads the socials column defensively: anything malformed is dropped. */
export function parseSocials(value: unknown): EmailSocialLink[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const links: EmailSocialLink[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { platform, url } = item as Record<string, unknown>;
    if (typeof platform !== 'string' || typeof url !== 'string') continue;
    if (!SOCIAL_PLATFORMS.includes(platform as SocialPlatform) || seen.has(platform)) continue;
    seen.add(platform);
    links.push({ platform: platform as SocialPlatform, url });
  }
  return links;
}

export function settingsFromRow(row: BrandingRow): EmailBrandingSettings {
  return {
    colors: {
      page: row.pageColor,
      header: row.headerColor,
      banner: row.bannerColor,
      accent: row.accentColor,
      footer: row.footerColor,
    },
    showBanner: row.showBanner,
    contact: {
      heading: row.contactHeading,
      supportEmail: row.supportEmail,
      phoneLabel: row.phoneLabel,
      phone: row.phone,
      buttonLabel: row.buttonLabel,
      buttonUrl: row.buttonUrl,
    },
    socials: parseSocials(row.socials),
    footerText: row.footerText,
  };
}

/**
 * Turns an editable template, the saved wording and the audience's branding into
 * the email that is sent. Saved settings are cached for a minute; when they
 * can't be read, the defaults are used so sign-in codes and alerts still go out.
 */
@Injectable()
export class EmailContentService {
  private readonly logger = new Logger(EmailContentService.name);
  private brandingCache = new Map<EmailAudience, Cached<BrandingRow | null>>();
  private overridesCache: Cached<ReadonlyMap<string, Record<string, unknown>>> | null = null;

  constructor(
    @Inject(emailConfig.KEY) private readonly email: ConfigType<typeof emailConfig>,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  /** The branding used when nothing is saved for this audience. */
  defaults(audience: EmailAudience): EmailBrandingSettings {
    return defaultBranding(audience, {
      webappUrl: this.app.webappUrl,
      supportEmail: this.email.brand.supportEmail,
    });
  }

  /** The audience's saved branding settings (cached), or the defaults. */
  async settings(audience: EmailAudience): Promise<EmailBrandingSettings> {
    const row = await this.brandingRow(audience);
    return row ? settingsFromRow(row) : this.defaults(audience);
  }

  /** The default logo and banner addresses for this audience. */
  defaultImages(audience: EmailAudience): { logoUrl: string; bannerUrl: string } {
    return {
      logoUrl: this.email.brand.logoUrl,
      bannerUrl: `${this.email.brand.assetsUrl}/email/banner-${audience}.png`,
    };
  }

  /** The public address of a stored image, or null. */
  imageUrl(key: string | null): string | null {
    return this.storage.publicUrlOrNull(key);
  }

  /** Forgets cached settings, after an administrator saves a change. */
  invalidate(): void {
    this.brandingCache.clear();
    this.overridesCache = null;
  }

  /** Renders and addresses one email. Never throws because settings can't be read. */
  async compose(key: EmailTemplateKey, to: string, data: TemplateData): Promise<EmailMessage> {
    const template = getTemplate(key);
    const [row, saved] = await Promise.all([
      this.brandingRow(template.audience),
      this.savedFields(key),
    ]);
    const brand = this.brand(template.audience, row);
    const rendered = await renderTemplate(template, resolveCopy(template, saved), brand, data);
    return {
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      // Candidate emails are written to the delivery log (never their content).
      ...(template.audience === 'candidate' ? { tracking: { templateKey: key } } : {}),
    };
  }

  /**
   * Renders a template for the dashboard: with draft wording or branding when
   * given, otherwise with what is saved. Uses the template's sample data.
   */
  async preview(
    template: TemplateDefinition,
    draft: { fields?: Readonly<Record<string, string>>; branding?: EmailBrandingSettings } = {},
  ): Promise<RenderedEmail> {
    const [row, saved] = await Promise.all([
      this.brandingRow(template.audience, true),
      draft.fields ? Promise.resolve({}) : this.savedFields(template.key, true),
    ]);
    const brand = this.brand(template.audience, row, draft.branding);
    const copy = resolveCopy(template, draft.fields ?? saved);
    return renderTemplate(template, copy, brand, template.sample);
  }

  /** The branding ready to render, from a saved row (or none) and optional draft settings. */
  brand(
    audience: EmailAudience,
    row: BrandingRow | null,
    draft?: EmailBrandingSettings,
  ): EmailBrand {
    const settings = draft ?? (row ? settingsFromRow(row) : this.defaults(audience));
    const defaults = this.defaultImages(audience);
    const customLogo = this.imageUrl(row?.logoKey ?? null);
    const customBanner = this.imageUrl(row?.bannerKey ?? null);
    const hasLogoSize = customLogo && row?.logoWidth && row.logoHeight;
    return {
      ...settings,
      productName: this.email.brand.productName,
      audience,
      logoUrl: customLogo ?? defaults.logoUrl,
      logoOnDarkUrl: customLogo ?? this.email.brand.logoOnDarkUrl,
      logoWidth: hasLogoSize ? (row.logoWidth ?? DEFAULT_LOGO.width) : DEFAULT_LOGO.width,
      logoHeight: hasLogoSize ? (row.logoHeight ?? DEFAULT_LOGO.height) : DEFAULT_LOGO.height,
      bannerUrl: customBanner ?? defaults.bannerUrl,
      assetsUrl: this.email.brand.assetsUrl,
    };
  }

  /** The saved branding row, or null. Fresh reads skip the cache (the dashboard). */
  async brandingRow(audience: EmailAudience, fresh = false): Promise<BrandingRow | null> {
    const cached = this.brandingCache.get(audience);
    if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
    try {
      const row = await this.prisma.emailBranding.findUnique({
        where: { audience: AUDIENCE_TO_DB[audience] },
      });
      this.brandingCache.set(audience, { value: row, at: Date.now() });
      return row;
    } catch (error: unknown) {
      if (fresh) throw error;
      this.logger.error(`Email branding could not be read; using defaults: ${String(error)}`);
      return cached?.value ?? null;
    }
  }

  private async savedFields(key: string, fresh = false): Promise<Record<string, unknown>> {
    const cached = this.overridesCache;
    if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value.get(key) ?? {};
    try {
      const rows = await this.prisma.emailTemplateOverride.findMany({
        select: { key: true, fields: true },
      });
      const map = new Map<string, Record<string, unknown>>();
      for (const row of rows) {
        if (row.fields && typeof row.fields === 'object' && !Array.isArray(row.fields)) {
          map.set(row.key, row.fields);
        }
      }
      this.overridesCache = { value: map, at: Date.now() };
      return map.get(key) ?? {};
    } catch (error: unknown) {
      if (fresh) throw error;
      this.logger.error(`Email wording could not be read; using defaults: ${String(error)}`);
      return cached?.value.get(key) ?? {};
    }
  }
}
