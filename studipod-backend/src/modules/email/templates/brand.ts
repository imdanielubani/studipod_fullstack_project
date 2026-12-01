/**
 * StudiPod email design tokens, taken from the admin dashboard's design
 * system (studipod-admin-dashboard/src/app/globals.css, --sp-* tokens).
 * Email clients need literal values, so they are copied rather than shared.
 */
export const EMAIL_COLORS = {
  brand: '#2563eb',
  brandDark: '#172554',
  brandSoft: '#eff6ff',
  accent: '#fb7185',
  page: '#f1f5f9',
  surface: '#ffffff',
  border: '#e2e8f0',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textTertiary: '#64748b',
  textOnBrand: '#ffffff',
  warningSoft: '#fff7ed',
  warningBorder: '#fed7aa',
} as const;

/** Inter where available (Apple Mail, some webmail), then safe system fonts. */
export const EMAIL_FONT_STACK =
  "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const EMAIL_MONO_STACK = "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

/** Per-environment brand settings (see emailConfig.brand). */
export interface EmailBrand {
  readonly productName: string;
  /** Public HTTPS URL of the logo; email clients cannot load local files. */
  readonly logoUrl: string;
  /** Shown in the footer as the contact address; omitted when empty. */
  readonly supportEmail: string;
}
