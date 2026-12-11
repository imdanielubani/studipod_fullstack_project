import { describe, expect, it } from 'vitest';

import {
  brandingInputSchema,
  brandingSchema,
  templateDetailSchema,
  templateProblemSchema,
  type BrandingInput,
} from './contract';

const valid: BrandingInput = {
  colors: {
    page: '#2563eb',
    header: '#ffffff',
    banner: '#eff6ff',
    accent: '#2563eb',
    footer: '#172554',
  },
  showBanner: true,
  contact: {
    heading: 'Need help?',
    supportEmail: 'support@studipod.com',
    phoneLabel: 'Contact Center',
    phone: '02013303366',
    buttonLabel: 'Contact support',
    buttonUrl: 'https://app.studipod.com/help/contact',
  },
  socials: [{ platform: 'x', url: 'https://x.com/studipod' }],
  footerText: '',
};

const issuesOf = (input: BrandingInput) => {
  const parsed = brandingInputSchema.safeParse(input);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'));
};

describe('brandingInputSchema', () => {
  it('accepts the default branding', () => {
    expect(issuesOf(valid)).toEqual([]);
  });

  it('accepts empty optional contact details', () => {
    expect(
      issuesOf({
        ...valid,
        contact: { ...valid.contact, supportEmail: '', phone: '', buttonLabel: '', buttonUrl: '' },
      }),
    ).toEqual([]);
  });

  it('refuses colours that are not #rrggbb', () => {
    expect(issuesOf({ ...valid, colors: { ...valid.colors, page: 'blue' } })).toEqual([
      'colors.page',
    ]);
    expect(issuesOf({ ...valid, colors: { ...valid.colors, page: '#fff' } })).toEqual([
      'colors.page',
    ]);
  });

  it('needs a link when the button has a label, and only safe link types', () => {
    expect(issuesOf({ ...valid, contact: { ...valid.contact, buttonUrl: '' } })).toEqual([
      'contact.buttonUrl',
    ]);
    expect(
      issuesOf({ ...valid, contact: { ...valid.contact, buttonUrl: 'javascript:alert(1)' } }),
    ).toEqual(['contact.buttonUrl']);
    expect(
      issuesOf({ ...valid, contact: { ...valid.contact, buttonUrl: 'tel:+2342013303366' } }),
    ).toEqual([]);
  });

  it('checks the support email and phone', () => {
    expect(issuesOf({ ...valid, contact: { ...valid.contact, supportEmail: 'support' } })).toEqual([
      'contact.supportEmail',
    ]);
    expect(issuesOf({ ...valid, contact: { ...valid.contact, phone: 'call us' } })).toEqual([
      'contact.phone',
    ]);
  });

  it('allows each social platform once, web links only, at most 7', () => {
    expect(
      issuesOf({
        ...valid,
        socials: [
          { platform: 'x', url: 'https://x.com/a' },
          { platform: 'x', url: 'https://x.com/b' },
        ],
      }),
    ).toEqual(['socials.1.platform']);
    expect(issuesOf({ ...valid, socials: [{ platform: 'x', url: 'ftp://x' }] })).toEqual([
      'socials.0.url',
    ]);
    expect(issuesOf({ ...valid, footerText: 'a'.repeat(301) })).toEqual(['footerText']);
  });
});

describe('response schemas', () => {
  it('reads a template and its fields', () => {
    const parsed = templateDetailSchema.parse({
      key: 'staff.sign-in-code',
      audience: 'staff',
      group: 'Sign-in and security',
      name: 'Sign-in code',
      description: 'Sent after the right password.',
      customised: false,
      updatedAt: null,
      updatedBy: null,
      variables: [{ name: 'code', label: 'Sign-in code', sample: '042917' }],
      fields: [
        {
          key: 'subject',
          label: 'Subject',
          kind: 'line',
          required: true,
          hint: null,
          maxLength: 200,
          value: '{{code}} is your code',
          defaultValue: '{{code}} is your code',
        },
      ],
    });
    expect(parsed.fields[0]?.kind).toBe('line');
  });

  it('reads branding and a field problem', () => {
    expect(
      brandingSchema.parse({
        ...valid,
        audience: 'candidate',
        logo: { url: '/logos/studipod-logo.png', custom: false },
        banner: { url: '/email/banner-candidate.png', custom: false },
        customised: false,
        updatedAt: null,
        updatedBy: null,
      }).audience,
    ).toBe('candidate');
    expect(
      templateProblemSchema.parse({ field: 'intro', problem: 'UNKNOWN_VARIABLE', variable: 'x' })
        .variable,
    ).toBe('x');
  });
});
