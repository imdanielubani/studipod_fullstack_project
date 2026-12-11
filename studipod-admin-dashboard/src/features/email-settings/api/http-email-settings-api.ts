import { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  EMAIL_SETTINGS_ENDPOINTS as E,
  IMAGE_UPLOAD_TIMEOUT_MS,
  brandingSchema,
  renderedEmailSchema,
  templateDetailSchema,
  templateSummarySchema,
  testSentSchema,
  type EmailSettingsApi,
} from './contract';

/** EmailSettingsApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpEmailSettingsApi(http: HttpClient): EmailSettingsApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });

  return {
    listTemplates: () => call(E.templates, z.array(templateSummarySchema)),
    getTemplate: (key) => call(E.template(key), templateDetailSchema),
    saveTemplate: (key, fields) => call(E.template(key), templateDetailSchema, 'PUT', { fields }),
    resetTemplate: (key) => call(E.template(key), templateDetailSchema, 'DELETE'),
    previewTemplate: (key, draft) => call(E.preview(key), renderedEmailSchema, 'POST', draft),
    sendTest: (key, fields) => call(E.test(key), testSentSchema, 'POST', fields ? { fields } : {}),
    getBranding: (audience) => call(E.branding(audience), brandingSchema),
    saveBranding: (audience, input) => call(E.branding(audience), brandingSchema, 'PUT', input),
    uploadImage: (audience, kind, file) => {
      const form = new FormData();
      form.append('image', file, file.name);
      return http.request(E.image(audience, kind), {
        method: 'PUT',
        authenticated: true,
        body: form,
        schema: brandingSchema,
        // Large images on slow connections need longer than ordinary requests.
        timeoutMs: IMAGE_UPLOAD_TIMEOUT_MS,
      });
    },
    removeImage: (audience, kind) => call(E.image(audience, kind), brandingSchema, 'DELETE'),
  };
}
