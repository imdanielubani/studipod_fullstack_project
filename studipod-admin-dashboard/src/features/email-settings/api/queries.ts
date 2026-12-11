'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Audience, BrandingInput, ImageKind, PreviewDraft } from './contract';
import { loadEmailSettingsApi } from './index';

/** Query keys for the email settings screens. */
export const emailSettingsKeys = {
  all: ['email-settings'] as const,
  templates: () => [...emailSettingsKeys.all, 'templates'] as const,
  template: (key: string) => [...emailSettingsKeys.all, 'template', key] as const,
  branding: (audience: Audience) => [...emailSettingsKeys.all, 'branding', audience] as const,
  preview: (key: string, draft: PreviewDraft) =>
    [...emailSettingsKeys.all, 'preview', key, draft] as const,
};

const api = loadEmailSettingsApi;

export const useEmailTemplates = () =>
  useQuery({
    queryKey: emailSettingsKeys.templates(),
    queryFn: async () => (await api()).listTemplates(),
  });

export const useEmailTemplate = (key: string) =>
  useQuery({
    queryKey: emailSettingsKeys.template(key),
    queryFn: async () => (await api()).getTemplate(key),
  });

export const useEmailBranding = (audience: Audience) =>
  useQuery({
    queryKey: emailSettingsKeys.branding(audience),
    queryFn: async () => (await api()).getBranding(audience),
  });

/**
 * The rendered email for a draft. The last preview stays on screen while the
 * next one renders; a draft the backend refuses keeps the error, not a retry loop.
 */
export const useEmailPreview = (key: string, draft: PreviewDraft, enabled = true) =>
  useQuery({
    queryKey: emailSettingsKeys.preview(key, draft),
    queryFn: async () => (await api()).previewTemplate(key, draft),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
    enabled,
  });

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: emailSettingsKeys.all });
}

export const useSaveTemplate = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ key, fields }: { key: string; fields: Record<string, string> }) =>
      (await api()).saveTemplate(key, fields),
    onSuccess: () => refresh(),
  });
};

export const useResetTemplate = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (key: string) => (await api()).resetTemplate(key),
    onSuccess: () => refresh(),
  });
};

export const useSendTestEmail = () =>
  useMutation({
    mutationFn: async ({ key, fields }: { key: string; fields?: Record<string, string> }) =>
      (await api()).sendTest(key, fields),
  });

export const useSaveBranding = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ audience, input }: { audience: Audience; input: BrandingInput }) =>
      (await api()).saveBranding(audience, input),
    onSuccess: () => refresh(),
  });
};

export const useUploadBrandingImage = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      audience,
      kind,
      file,
    }: {
      audience: Audience;
      kind: ImageKind;
      file: File;
    }) => (await api()).uploadImage(audience, kind, file),
    onSuccess: () => refresh(),
  });
};

export const useRemoveBrandingImage = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ audience, kind }: { audience: Audience; kind: ImageKind }) =>
      (await api()).removeImage(audience, kind),
    onSuccess: () => refresh(),
  });
};
