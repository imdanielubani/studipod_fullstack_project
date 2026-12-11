import { z } from 'zod';

/**
 * Settings › Email templates. Implemented in studipod-backend under
 * /api/v1/admin/email-templates and /api/v1/admin/email-branding. Reading needs
 * emails.view; saving, uploading and sending a test need emails.manage too.
 * Candidates get the webapp emails; staff get the admin dashboard emails, and
 * each audience has its own branding.
 */
const enc = encodeURIComponent;

export const AUDIENCES = ['candidate', 'staff'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const SOCIAL_PLATFORMS = [
  'facebook',
  'x',
  'instagram',
  'linkedin',
  'youtube',
  'tiktok',
  'whatsapp',
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  facebook: 'Facebook',
  x: 'X',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
};

export const COLOR_KEYS = ['page', 'header', 'banner', 'accent', 'footer'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export type ImageKind = 'logo' | 'banner';

export const EMAIL_SETTINGS_ENDPOINTS = {
  templates: 'admin/email-templates',
  template: (key: string) => `admin/email-templates/${enc(key)}`,
  preview: (key: string) => `admin/email-templates/${enc(key)}/preview`,
  test: (key: string) => `admin/email-templates/${enc(key)}/test`,
  branding: (audience: Audience) => `admin/email-branding/${enc(audience)}`,
  image: (audience: Audience, kind: ImageKind) => `admin/email-branding/${enc(audience)}/${kind}`,
} as const;

/** Error codes the email screens branch on. */
export const EMAIL_SETTINGS_ERROR_CODES = {
  notFound: 'NOT_FOUND',
  templateInvalid: 'EMAIL_TEMPLATE_INVALID',
  validation: 'VALIDATION_FAILED',
  rateLimited: 'RATE_LIMITED',
  imageMissing: 'IMAGE_MISSING',
  imageTooLarge: 'IMAGE_TOO_LARGE',
  imageInvalid: 'IMAGE_INVALID',
  storageUnavailable: 'STORAGE_UNAVAILABLE',
} as const;

/** Limits the backend applies; the forms check the same ones. */
export const EMAIL_LIMITS = {
  line: 200,
  text: 2000,
  contactHeading: 60,
  supportEmail: 254,
  phoneLabel: 40,
  buttonLabel: 30,
  url: 500,
  footerText: 300,
  socials: 7,
  imageBytes: 5 * 1024 * 1024,
  imageTypes: ['image/png', 'image/jpeg', 'image/webp'] as ReadonlyArray<string>,
  logoMinWidth: 120,
  bannerMinWidth: 600,
  bannerMinHeight: 180,
} as const;

/** How long an image upload may take on a slow connection. */
export const IMAGE_UPLOAD_TIMEOUT_MS = 60_000;

const iso = z.string();
const audienceSchema = z.enum(AUDIENCES);

export const templateSummarySchema = z.object({
  key: z.string(),
  audience: audienceSchema,
  group: z.string(),
  name: z.string(),
  description: z.string(),
  customised: z.boolean(),
  updatedAt: iso.nullable(),
  updatedBy: z.string().nullable(),
});
export type TemplateSummary = z.infer<typeof templateSummarySchema>;

export const templateVariableSchema = z.object({
  name: z.string(),
  label: z.string(),
  sample: z.string(),
});
export type TemplateVariable = z.infer<typeof templateVariableSchema>;

export const templateFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: z.enum(['line', 'text']),
  required: z.boolean(),
  hint: z.string().nullable(),
  maxLength: z.number().int().positive(),
  value: z.string(),
  defaultValue: z.string(),
});
export type TemplateField = z.infer<typeof templateFieldSchema>;

export const templateDetailSchema = templateSummarySchema.extend({
  variables: z.array(templateVariableSchema),
  fields: z.array(templateFieldSchema),
});
export type TemplateDetail = z.infer<typeof templateDetailSchema>;

export const renderedEmailSchema = z.object({
  subject: z.string(),
  previewText: z.string(),
  html: z.string(),
  text: z.string(),
});
export type RenderedEmail = z.infer<typeof renderedEmailSchema>;

export const testSentSchema = z.object({ sentTo: z.string() });
export type TestSent = z.infer<typeof testSentSchema>;

/** Why edited wording can't be saved (meta of EMAIL_TEMPLATE_INVALID). */
export const templateProblemSchema = z.object({
  field: z.string(),
  problem: z.enum(['UNKNOWN_FIELD', 'REQUIRED', 'TOO_LONG', 'UNKNOWN_VARIABLE']),
  maxLength: z.number().optional(),
  variable: z.string().optional(),
});
export type TemplateProblem = z.infer<typeof templateProblemSchema>;

export const imageProblemSchema = z.object({
  problem: z.enum(['NOT_AN_IMAGE', 'UNSUPPORTED_FORMAT', 'TOO_SMALL']),
});

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #2563eb.');

export const colorsSchema = z.object({
  page: colorSchema,
  header: colorSchema,
  banner: colorSchema,
  accent: colorSchema,
  footer: colorSchema,
});
export type EmailColors = z.infer<typeof colorsSchema>;

const LINK_PREFIXES = ['https://', 'http://', 'mailto:', 'tel:'] as const;
const WEB_PREFIXES = ['https://', 'http://'] as const;
const startsWithAny = (value: string, prefixes: ReadonlyArray<string>) =>
  prefixes.some((prefix) => value.toLowerCase().startsWith(prefix));

export const contactSchema = z
  .object({
    heading: z.string().max(EMAIL_LIMITS.contactHeading, 'Keep it to 60 characters.'),
    supportEmail: z
      .string()
      .max(EMAIL_LIMITS.supportEmail, 'Keep it to 254 characters.')
      .refine((value) => value === '' || z.email().safeParse(value).success, {
        message: 'Enter an email address, like support@studipod.com.',
      }),
    phoneLabel: z.string().max(EMAIL_LIMITS.phoneLabel, 'Keep it to 40 characters.'),
    phone: z.string().refine((value) => value === '' || /^[0-9+()\s.-]{3,30}$/.test(value), {
      message: 'Use digits, spaces and + ( ) . - only, 3 to 30 characters.',
    }),
    buttonLabel: z.string().max(EMAIL_LIMITS.buttonLabel, 'Keep it to 30 characters.'),
    buttonUrl: z
      .string()
      .max(EMAIL_LIMITS.url, 'Keep it to 500 characters.')
      .refine((value) => value === '' || startsWithAny(value, LINK_PREFIXES), {
        message: 'Start the link with https://, http://, mailto: or tel:.',
      }),
  })
  .superRefine((contact, context) => {
    if (contact.buttonLabel.trim() && !contact.buttonUrl.trim()) {
      context.addIssue({
        code: 'custom',
        path: ['buttonUrl'],
        message: 'Add the link the button opens.',
      });
    }
  });
export type EmailContact = z.infer<typeof contactSchema>;

export const socialLinkSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
  url: z
    .string()
    .min(1, 'Add the link.')
    .max(EMAIL_LIMITS.url, 'Keep it to 500 characters.')
    .refine((value) => startsWithAny(value, WEB_PREFIXES), {
      message: 'Start the link with https://.',
    }),
});
export type SocialLink = z.infer<typeof socialLinkSchema>;

export const brandingInputSchema = z.object({
  colors: colorsSchema,
  showBanner: z.boolean(),
  contact: contactSchema,
  socials: z
    .array(socialLinkSchema)
    .max(EMAIL_LIMITS.socials, 'Add at most 7 social links.')
    .superRefine((links, context) => {
      const seen = new Set<string>();
      links.forEach((link, index) => {
        if (seen.has(link.platform)) {
          context.addIssue({
            code: 'custom',
            path: [index, 'platform'],
            message: 'Each platform can be added once.',
          });
        }
        seen.add(link.platform);
      });
    }),
  footerText: z.string().max(EMAIL_LIMITS.footerText, 'Keep it to 300 characters.'),
});
export type BrandingInput = z.infer<typeof brandingInputSchema>;

const imageSchema = z.object({ url: z.string(), custom: z.boolean() });

export const brandingSchema = z.object({
  audience: audienceSchema,
  colors: colorsSchema,
  showBanner: z.boolean(),
  logo: imageSchema,
  banner: imageSchema,
  contact: z.object({
    heading: z.string(),
    supportEmail: z.string(),
    phoneLabel: z.string(),
    phone: z.string(),
    buttonLabel: z.string(),
    buttonUrl: z.string(),
  }),
  socials: z.array(z.object({ platform: z.enum(SOCIAL_PLATFORMS), url: z.string() })),
  footerText: z.string(),
  customised: z.boolean(),
  updatedAt: iso.nullable(),
  updatedBy: z.string().nullable(),
});
export type Branding = z.infer<typeof brandingSchema>;

/** The editable part of saved branding, as the form starts it. */
export function brandingInputOf(branding: Branding): BrandingInput {
  return {
    colors: { ...branding.colors },
    showBanner: branding.showBanner,
    contact: { ...branding.contact },
    socials: branding.socials.map((link) => ({ ...link })),
    footerText: branding.footerText,
  };
}

export type PreviewDraft = {
  fields?: Readonly<Record<string, string>>;
  branding?: BrandingInput;
};

export interface EmailSettingsApi {
  listTemplates(): Promise<TemplateSummary[]>;
  getTemplate(key: string): Promise<TemplateDetail>;
  saveTemplate(key: string, fields: Readonly<Record<string, string>>): Promise<TemplateDetail>;
  resetTemplate(key: string): Promise<TemplateDetail>;
  previewTemplate(key: string, draft: PreviewDraft): Promise<RenderedEmail>;
  sendTest(key: string, fields?: Readonly<Record<string, string>>): Promise<TestSent>;
  getBranding(audience: Audience): Promise<Branding>;
  saveBranding(audience: Audience, input: BrandingInput): Promise<Branding>;
  uploadImage(audience: Audience, kind: ImageKind, file: File): Promise<Branding>;
  removeImage(audience: Audience, kind: ImageKind): Promise<Branding>;
}
