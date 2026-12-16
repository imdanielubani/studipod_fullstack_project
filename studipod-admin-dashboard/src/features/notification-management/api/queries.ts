'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import type {
  AnnouncementInput,
  AnnouncementPage,
  AudienceFilter,
  Channel,
  DeliveryListQuery,
  EditableChannel,
  RuleSettings,
  TemplateListQuery,
} from './contract';
import { loadNotificationApi } from './index';

/** Query keys for the notification screens. */
export const notificationKeys = {
  all: ['notifications'] as const,
  templates: () => [...notificationKeys.all, 'templates'] as const,
  templateList: (query: TemplateListQuery) => [...notificationKeys.templates(), query] as const,
  template: (channel: EditableChannel, key: string) =>
    [...notificationKeys.all, 'template', channel, key] as const,
  deliveries: () => [...notificationKeys.all, 'deliveries'] as const,
  deliveryList: (query: DeliveryListQuery) => [...notificationKeys.deliveries(), query] as const,
  delivery: (id: string) => [...notificationKeys.all, 'delivery', id] as const,
  rules: () => [...notificationKeys.all, 'reminder-rules'] as const,
  announcements: () => [...notificationKeys.all, 'announcements'] as const,
  announcementList: (page: number) => [...notificationKeys.announcements(), page] as const,
  audienceOptions: () => [...notificationKeys.all, 'audience-options'] as const,
  audienceCount: (filter: AudienceFilter) =>
    [
      ...notificationKeys.all,
      'audience-count',
      [...filter.countries].sort().join(','),
      [...filter.exams].sort().join(','),
      filter.verifiedOnly,
    ] as const,
};

const api = loadNotificationApi;
/** The delivery log refreshes on its own, so messages being sent settle without a reload. */
const DELIVERY_REFRESH_MS = 30_000;
/** While an announcement is queued or sending, its counts refresh every few seconds. */
const ANNOUNCEMENT_SENDING_REFRESH_MS = 4000;
/** While one is scheduled, the list refreshes so it shows as sending once its time comes. */
const ANNOUNCEMENT_SCHEDULED_REFRESH_MS = 30_000;
/** Catalogue choices change rarely. */
const AUDIENCE_OPTIONS_STALE_MS = 5 * 60_000;
const AUDIENCE_COUNT_STALE_MS = 30_000;

export const isAnnouncementInFlight = (page: AnnouncementPage | undefined) =>
  Boolean(page?.items.some((item) => item.status === 'queued' || item.status === 'sending'));

const hasScheduled = (page: AnnouncementPage | undefined) =>
  Boolean(page?.items.some((item) => item.status === 'scheduled'));

/** The three channel counts in the header come from one small request each. */
export const useTemplateList = (query: TemplateListQuery, enabled = true) =>
  useQuery({
    queryKey: notificationKeys.templateList(query),
    queryFn: async () => (await api()).listTemplates(query),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useTemplate = (channel: EditableChannel, key: string, enabled = true) =>
  useQuery({
    queryKey: notificationKeys.template(channel, key),
    queryFn: async () => (await api()).getTemplate(channel, key),
    enabled,
  });

export const useDeliveryList = (query: DeliveryListQuery, enabled = true) =>
  useQuery({
    queryKey: notificationKeys.deliveryList(query),
    queryFn: async () => (await api()).listDeliveries(query),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: DELIVERY_REFRESH_MS,
  });

export const useDelivery = (id: string | null) =>
  useQuery({
    queryKey: notificationKeys.delivery(id ?? ''),
    queryFn: async () => (await api()).getDelivery(id ?? ''),
    enabled: id !== null,
  });

export const useReminderRules = (enabled = true) =>
  useQuery({
    queryKey: notificationKeys.rules(),
    queryFn: async () => (await api()).getReminderRules(),
    enabled,
  });

const refreshTemplates = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: notificationKeys.templates() });

export const useTurnOff = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      channel,
      key,
      reason,
    }: {
      channel: Channel;
      key: string;
      reason: string;
    }) => (await api()).turnOff(channel, key, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
};

export const useTurnOn = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      channel,
      key,
      reason,
    }: {
      channel: Channel;
      key: string;
      reason: string;
    }) => (await api()).turnOn(channel, key, reason || undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
};

export const useSendTest = () =>
  useMutation({
    mutationFn: async ({ channel, key }: { channel: Channel; key: string }) =>
      (await api()).sendTest(channel, key),
  });

export const usePublishTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      channel,
      key,
      title,
      body,
      reason,
    }: {
      channel: EditableChannel;
      key: string;
      title: string;
      body: string;
      reason: string;
    }) => (await api()).publishTemplate(channel, key, { title, body, reason }),
    onSuccess: (detail) => {
      queryClient.setQueryData(notificationKeys.template(detail.channel, detail.key), detail);
      void refreshTemplates(queryClient);
    },
  });
};

export const useSendAgain = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api()).sendAgain(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.deliveries() });
    },
    onError: (_error, id) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.delivery(id) });
    },
  });
};

export type SaveRuleInput =
  | { key: 'session'; settings: RuleSettings['session']; reason?: string }
  | { key: 'inactivity'; settings: RuleSettings['inactivity']; reason?: string }
  | { key: 'setup'; settings: RuleSettings['setup']; reason?: string }
  | { key: 'digests'; settings: RuleSettings['digests']; reason?: string };

export const useSaveReminderRule = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveRuleInput) => {
      const client = await api();
      switch (input.key) {
        case 'session':
          return client.saveReminderRule('session', input.settings, input.reason);
        case 'inactivity':
          return client.saveReminderRule('inactivity', input.settings, input.reason);
        case 'setup':
          return client.saveReminderRule('setup', input.settings, input.reason);
        case 'digests':
          return client.saveReminderRule('digests', input.settings, input.reason);
      }
    },
    onSuccess: (rules) => queryClient.setQueryData(notificationKeys.rules(), rules),
  });
};

export const useAnnouncementList = (page: number, enabled = true) =>
  useQuery({
    queryKey: notificationKeys.announcementList(page),
    queryFn: async () => (await api()).listAnnouncements(page),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      isAnnouncementInFlight(query.state.data)
        ? ANNOUNCEMENT_SENDING_REFRESH_MS
        : hasScheduled(query.state.data)
          ? ANNOUNCEMENT_SCHEDULED_REFRESH_MS
          : false,
  });

export const useAudienceOptions = (enabled = true) =>
  useQuery({
    queryKey: notificationKeys.audienceOptions(),
    queryFn: async () => (await api()).getAudienceOptions(),
    enabled,
    staleTime: AUDIENCE_OPTIONS_STALE_MS,
  });

/** Pass a settled (debounced) filter: each change is one request. */
export const useAudienceCount = (filter: AudienceFilter, enabled = true) =>
  useQuery({
    queryKey: notificationKeys.audienceCount(filter),
    queryFn: async () => (await api()).countAudience(filter),
    enabled,
    staleTime: AUDIENCE_COUNT_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const useCancelAnnouncement = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api()).cancelAnnouncement(id),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.announcements() });
    },
  });
};

export const useStartAnnouncement = () =>
  useMutation({
    mutationFn: async (input: AnnouncementInput) => (await api()).startAnnouncement(input),
  });

export const useResendAnnouncementCode = () =>
  useMutation({
    mutationFn: async (challengeId: string) => (await api()).resendAnnouncementCode(challengeId),
  });

export const useConfirmAnnouncement = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await api()).confirmAnnouncement(challengeId, code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.announcements() });
      void queryClient.invalidateQueries({ queryKey: notificationKeys.deliveries() });
    },
  });
};
