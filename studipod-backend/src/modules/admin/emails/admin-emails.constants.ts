/** Rules for Settings › Email templates. The dashboard checks the same limits. */
export const EMAIL_BRANDING_RULES = {
  headingMaxLength: 60,
  supportEmailMaxLength: 254,
  phoneLabelMaxLength: 40,
  /** Digits, spaces, +, (), dots and hyphens. */
  phonePattern: /^[0-9+()\s.-]{3,30}$/,
  buttonLabelMaxLength: 30,
  urlMaxLength: 500,
  /** Where the help button may point. */
  buttonUrlPattern: /^(https?:\/\/|mailto:|tel:)\S+$/i,
  socialUrlPattern: /^https?:\/\/\S+$/i,
  maxSocials: 7,
  footerTextMaxLength: 300,
  colorPattern: /^#[0-9a-fA-F]{6}$/,
} as const;

/** Edited wording: at most this many fields in one request. */
export const MAX_TEMPLATE_FIELDS = 40;

/** The multipart field that carries a logo or banner. */
export const EMAIL_IMAGE_FIELD = 'image';

export const ADMIN_EMAILS_AUDIT = {
  templateUpdated: 'admin.emails.template_updated',
  templateReset: 'admin.emails.template_reset',
  testSent: 'admin.emails.test_sent',
  brandingUpdated: 'admin.emails.branding_updated',
  logoUpdated: 'admin.emails.logo_updated',
  logoRemoved: 'admin.emails.logo_removed',
  bannerUpdated: 'admin.emails.banner_updated',
  bannerRemoved: 'admin.emails.banner_removed',
} as const;

export const ADMIN_EMAILS_ERROR_CODES = {
  templateInvalid: 'EMAIL_TEMPLATE_INVALID',
  imageMissing: 'IMAGE_MISSING',
  imageTooLarge: 'IMAGE_TOO_LARGE',
  imageInvalid: 'IMAGE_INVALID',
  storageUnavailable: 'STORAGE_UNAVAILABLE',
  testNotSent: 'EMAIL_NOT_SENT',
} as const;
