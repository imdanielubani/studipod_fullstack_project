import type { EmailAudience, EmailBrandingSettings } from '../templates/brand';

/** The Contact Center line shown in every email until an administrator changes it. */
export const DEFAULT_CONTACT_PHONE = '02013303366';

/**
 * How each audience's emails look before anyone changes them in Settings.
 * Candidates get StudiPod blue on a bold blue page; staff get a navy, quieter look.
 */
export function defaultBranding(
  audience: EmailAudience,
  links: { readonly webappUrl: string; readonly supportEmail: string },
): EmailBrandingSettings {
  const contact = {
    heading: 'Need help?',
    supportEmail: links.supportEmail,
    phoneLabel: 'Contact Center',
    phone: DEFAULT_CONTACT_PHONE,
  };
  if (audience === 'candidate') {
    return {
      colors: {
        page: '#2563eb',
        header: '#ffffff',
        banner: '#eff6ff',
        accent: '#2563eb',
        footer: '#172554',
      },
      showBanner: true,
      contact: {
        ...contact,
        buttonLabel: 'Contact support',
        buttonUrl: `${links.webappUrl.replace(/\/+$/, '')}/help/contact`,
      },
      socials: [],
      footerText: '',
    };
  }
  return {
    colors: {
      page: '#e2e8f0',
      header: '#172554',
      banner: '#f1f5f9',
      accent: '#1d4ed8',
      footer: '#0f172a',
    },
    showBanner: true,
    contact: {
      ...contact,
      buttonLabel: 'Email support',
      buttonUrl: `mailto:${links.supportEmail}`,
    },
    socials: [],
    footerText: '',
  };
}
