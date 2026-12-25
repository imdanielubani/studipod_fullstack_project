import { describe, expect, it } from 'vitest';

import { isApiError } from '@/services/http/api-error';

import { brandingInputOf } from '@/features/email-settings/api/contract';
import { createMockEmailSettingsApi } from '@tests/fixtures/email-settings/mock-email-settings-api';

const createApi = () => createMockEmailSettingsApi({ latencyMs: 0 });

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the call to fail');
}

describe('mock email settings API', () => {
  it('lists the 23 emails, candidates first', async () => {
    const templates = await createApi().listTemplates();
    expect(templates).toHaveLength(23);
    expect(templates.filter((item) => item.audience === 'candidate')).toHaveLength(15);
    expect(templates[0]?.key).toBe('candidate.verify-email');
    expect(templates.at(-1)?.audience).toBe('staff');
  });

  it('saves only changed wording and marks the email customised', async () => {
    const api = createApi();
    const detail = await api.getTemplate('staff.sign-in-code');
    const fields = Object.fromEntries(detail.fields.map((field) => [field.key, field.value]));
    const saved = await api.saveTemplate('staff.sign-in-code', {
      ...fields,
      heading: '  Your code is here  ',
    });
    expect(saved.customised).toBe(true);
    expect(saved.updatedBy).toBe('Daniel Ubani');
    expect(saved.fields.find((field) => field.key === 'heading')?.value).toBe('Your code is here');

    const reset = await api.resetTemplate('staff.sign-in-code');
    expect(reset.customised).toBe(false);
    expect(reset.fields.find((field) => field.key === 'heading')?.value).toBe('Your sign-in code');
  });

  it('refuses unknown placeholders, empty required fields and long text', async () => {
    const api = createApi();
    const unknown = await errorOf(api.saveTemplate('staff.sign-in-code', { intro: 'Hi {{nope}}' }));
    expect(unknown.code).toBe('EMAIL_TEMPLATE_INVALID');
    expect(unknown.meta).toMatchObject({
      field: 'intro',
      problem: 'UNKNOWN_VARIABLE',
      variable: 'nope',
    });

    const empty = await errorOf(api.saveTemplate('staff.sign-in-code', { subject: '  ' }));
    expect(empty.meta).toMatchObject({ field: 'subject', problem: 'REQUIRED' });

    const long = await errorOf(
      api.saveTemplate('staff.sign-in-code', { subject: 'a'.repeat(201) }),
    );
    expect(long.meta).toMatchObject({ problem: 'TOO_LONG', maxLength: 200 });

    const missing = await errorOf(api.getTemplate('nope'));
    expect(missing.status).toBe(404);
  });

  it('previews the draft with sample data and escapes it', async () => {
    const api = createApi();
    const email = await api.previewTemplate('staff.sign-in-code', {
      fields: { heading: '<b>Code</b> for {{firstName}}' },
    });
    expect(email.subject).toBe('042917 is your StudiPod Admin sign-in code');
    expect(email.html).toContain('&lt;b&gt;Code&lt;/b&gt; for Daniel');
    expect(email.html).toContain('02013303366');
  });

  it('sends a test to the administrator, then asks them to wait', async () => {
    const api = createApi();
    await expect(api.sendTest('candidate.verify-email')).resolves.toEqual({
      sentTo: 'daniel.ubani@studipod.com',
    });
    const tooSoon = await errorOf(api.sendTest('candidate.verify-email'));
    expect(tooSoon.status).toBe(429);
  });

  it('checks and saves branding, and handles images', async () => {
    const api = createApi();
    const branding = await api.getBranding('staff');
    expect(branding.contact.buttonUrl).toBe('mailto:support@studipod.com');
    expect(branding.contact.phone).toBe('02013303366');

    const input = brandingInputOf(branding);
    const invalid = await errorOf(
      api.saveBranding('staff', { ...input, colors: { ...input.colors, page: 'red' } }),
    );
    expect(invalid.code).toBe('VALIDATION_FAILED');

    const saved = await api.saveBranding('staff', { ...input, footerText: 'Lagos, Nigeria' });
    expect(saved.footerText).toBe('Lagos, Nigeria');
    expect(saved.customised).toBe(true);

    const big = new File([new Uint8Array(6 * 1024 * 1024)], 'big.png', { type: 'image/png' });
    expect((await errorOf(api.uploadImage('staff', 'logo', big))).code).toBe('IMAGE_TOO_LARGE');
    const gif = new File(['x'], 'x.gif', { type: 'image/gif' });
    expect((await errorOf(api.uploadImage('staff', 'logo', gif))).meta).toEqual({
      problem: 'UNSUPPORTED_FORMAT',
    });

    const png = new File(['x'], 'logo.png', { type: 'image/png' });
    expect((await api.uploadImage('staff', 'logo', png)).logo.custom).toBe(true);
    expect((await api.removeImage('staff', 'logo')).logo).toEqual({
      url: '/logos/studipod-logo.png',
      custom: false,
    });
  });
});
