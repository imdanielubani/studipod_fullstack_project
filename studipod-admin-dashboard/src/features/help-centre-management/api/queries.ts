'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  ArticleChanges,
  ArticleInput,
  DraftInput,
  HelpArticleDetail,
  TopicChanges,
  TopicInput,
} from './contract';
import { loadHelpApi } from './index';

/** Query keys for Support › Help centre. */
export const helpKeys = {
  all: ['help-centre'] as const,
  overview: () => [...helpKeys.all, 'overview'] as const,
  article: (id: string) => [...helpKeys.all, 'article', id] as const,
  versions: (id: string, page: number) => [...helpKeys.all, 'versions', id, page] as const,
  version: (id: string, version: number) => [...helpKeys.all, 'version', id, version] as const,
  feedback: (id: string, page: number) => [...helpKeys.all, 'feedback', id, page] as const,
};

const api = loadHelpApi;

export const useHelpOverview = () =>
  useQuery({ queryKey: helpKeys.overview(), queryFn: async () => (await api()).overview() });

export const useHelpArticle = (id: string) =>
  useQuery({ queryKey: helpKeys.article(id), queryFn: async () => (await api()).getArticle(id) });

export const useHelpVersions = (id: string, page: number) =>
  useQuery({
    queryKey: helpKeys.versions(id, page),
    queryFn: async () => (await api()).versions(id, page),
    placeholderData: keepPreviousData,
  });

export const useHelpVersion = (id: string, version: number | null) =>
  useQuery({
    queryKey: helpKeys.version(id, version ?? 0),
    queryFn: async () => (await api()).version(id, version ?? 0),
    enabled: version !== null,
  });

/** Counts and comments from "Was this helpful?" for an article. */
export const useHelpFeedback = (id: string, page: number) =>
  useQuery({
    queryKey: helpKeys.feedback(id, page),
    queryFn: async () => (await api()).feedback(id, page),
    placeholderData: keepPreviousData,
  });

/** Refreshes the overview after any change. */
function useRefresh() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: helpKeys.overview() });
}

/** Puts the article in the cache and refreshes the overview and its history. */
function useStoreArticle() {
  const queryClient = useQueryClient();
  return (detail: HelpArticleDetail) => {
    queryClient.setQueryData(helpKeys.article(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: helpKeys.overview() });
    void queryClient.invalidateQueries({ queryKey: [...helpKeys.all, 'versions', detail.id] });
  };
}

export const useCreateTopic = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (input: TopicInput) => (await api()).createTopic(input),
    onSuccess: refresh,
  });
};

export const useUpdateTopic = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: TopicChanges }) =>
      (await api()).updateTopic(id, changes),
    onSuccess: refresh,
  });
};

export const useDeleteTopic = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => (await api()).deleteTopic(id),
    onSuccess: refresh,
  });
};

export const useReorderTopics = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => (await api()).reorderTopics(ids),
    onSuccess: (overview) => queryClient.setQueryData(helpKeys.overview(), overview),
  });
};

export const useReorderArticles = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ topicId, ids }: { topicId: string; ids: string[] }) =>
      (await api()).reorderArticles(topicId, ids),
    onSuccess: refresh,
  });
};

export const useCreateArticle = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async (input: ArticleInput) => (await api()).createArticle(input),
    onSuccess: store,
  });
};

export const useUpdateArticle = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: ArticleChanges }) =>
      (await api()).updateArticle(id, changes),
    onSuccess: store,
  });
};

export const useDeleteArticle = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => (await api()).deleteArticle(id),
    onSuccess: refresh,
  });
};

export const useSaveHelpDraft = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: DraftInput }) =>
      (await api()).saveDraft(id, input),
    onSuccess: store,
  });
};

export const usePublishArticle = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async ({ id, revision }: { id: string; revision: number }) =>
      (await api()).publish(id, revision),
    onSuccess: store,
  });
};

export const useUnpublishArticle = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async (id: string) => (await api()).unpublish(id),
    onSuccess: store,
  });
};

export const useRestoreHelpVersion = () => {
  const store = useStoreArticle();
  return useMutation({
    mutationFn: async ({
      id,
      version,
      revision,
    }: {
      id: string;
      version: number;
      revision: number;
    }) => (await api()).restore(id, version, revision),
    onSuccess: store,
  });
};
