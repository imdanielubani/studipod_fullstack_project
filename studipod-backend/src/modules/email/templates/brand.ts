/**
 * StudiPod email design tokens, taken from the admin dashboard's design
 * system (studipod-admin-dashboard/src/app/globals.css, --sp-* tokens).
 * Email clients need literal values, so they are copied rather than shared.
 * The colours an administrator can change live in the email branding instead.
 */
export const EMAIL_COLORS = {
  surface: '#ffffff',
  border: '#e2e8f0',
  muted: '#f8fafc',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textTertiary: '#64748b',
  warningSoft: '#fff7ed',
  warningBorder: '#fed7aa',
} as const;

/** Inter where available (Apple Mail, some webmail), then safe system fonts. */
export const EMAIL_FONT_STACK =
  "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const EMAIL_MONO_STACK = "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

/** Who an email is for: candidates use the webapp, staff use the admin dashboard. */
export type EmailAudience = 'candidate' | 'staff';
export const EMAIL_AUDIENCES: readonly EmailAudience[] = ['candidate', 'staff'];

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

export interface EmailColors {
  /** Behind the card. */
  readonly page: string;
  /** The logo bar. */
  readonly header: string;
  /** Behind the label and heading, under the banner. */
  readonly banner: string;
  /** Buttons, links, the code box and the label chip. */
  readonly accent: string;
  /** The footer with the social links. */
  readonly footer: string;
}

export interface EmailContact {
  /** "Need help?" */
  readonly heading: string;
  readonly supportEmail: string;
  /** "Contact Center" */
  readonly phoneLabel: string;
  readonly phone: string;
  /** No button when empty. */
  readonly buttonLabel: string;
  readonly buttonUrl: string;
}

export interface EmailSocialLink {
  readonly platform: SocialPlatform;
  readonly url: string;
}

/** Everything an administrator can change about how one audience's emails look. */
export interface EmailBrandingSettings {
  readonly colors: EmailColors;
  readonly showBanner: boolean;
  readonly contact: EmailContact;
  readonly socials: readonly EmailSocialLink[];
  /** Extra footer line, such as an address. Hidden when empty. */
  readonly footerText: string;
}

/** Branding ready to render: the settings plus image addresses. */
export interface EmailBrand extends EmailBrandingSettings {
  readonly productName: string;
  readonly audience: EmailAudience;
  /** Public HTTPS URLs in production: email clients cannot load private images. */
  readonly logoUrl: string;
  /** The logo on dark backgrounds (the same image when a custom logo is uploaded). */
  readonly logoOnDarkUrl: string;
  readonly logoWidth: number;
  readonly logoHeight: number;
  readonly bannerUrl: string;
  /** Base URL of the shared images: <assetsUrl>/email/social/on-dark/x.png. */
  readonly assetsUrl: string;
}

const HEX = /^#([0-9a-f]{6})$/i;

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a #rrggbb colour (0 black, 1 white). */
export function luminance(hex: string): number {
  const match = HEX.exec(hex);
  if (!match?.[1]) return 1;
  const n = Number.parseInt(match[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

const DARK_TEXT_LUMINANCE = luminance(EMAIL_COLORS.textPrimary);

/** True when white text has more contrast on this background than dark text. */
export function isDark(hex: string): boolean {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (DARK_TEXT_LUMINANCE + 0.05);
}

/** Readable text colours on a background, chosen automatically. */
export function textOn(hex: string): { readonly strong: string; readonly soft: string } {
  return isDark(hex)
    ? { strong: '#ffffff', soft: '#e2e8f0' }
    : { strong: EMAIL_COLORS.textPrimary, soft: EMAIL_COLORS.textSecondary };
}

/** A pale tint of a colour (mixed with white), for soft backgrounds. */
export function tint(hex: string, amount: number): string {
  const match = HEX.exec(hex);
  if (!match?.[1]) return EMAIL_COLORS.muted;
  const n = Number.parseInt(match[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const parts = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${parts.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
