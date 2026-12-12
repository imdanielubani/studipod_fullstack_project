'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import type {
  AppealAnswer,
  AppealListQuery,
  BlockListQuery,
  CaseDetail,
  CaseListQuery,
  DecisionInput,
  DecisionListQuery,
  ReportFromBlockInput,
} from './contract';
import { loadModerationApi } from './index';

/** Query keys for the moderation screens. */
export const moderationKeys = {
  all: ['moderation'] as const,
  summary: () => [...moderationKeys.all, 'summary'] as const,
  cases: (query: CaseListQuery) => [...moderationKeys.all, 'cases', query] as const,
  assignees: () => [...moderationKeys.all, 'assignees'] as const,
  case: (id: string) => [...moderationKeys.all, 'case', id] as const,
  messages: (id: string) => [...moderationKeys.all, 'messages', id] as const,
  blocksSummary: () => [...moderationKeys.all, 'blocks-summary'] as const,
  blocks: (query: BlockListQuery) => [...moderationKeys.all, 'blocks', query] as const,
  historySummary: () => [...moderationKeys.all, 'history-summary'] as const,
  decisions: (query: DecisionListQuery) => [...moderationKeys.all, 'decisions', query] as const,
  appeals: (query: AppealListQuery) => [...moderationKeys.all, 'appeals', query] as const,
  user: (id: string) => [...moderationKeys.all, 'user', id] as const,
};

const api = loadModerationApi;
/** The sidebar badge and queue totals refresh every minute. */
const SUMMARY_REFRESH_MS = 60_000;

export const useModerationSummary = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: moderationKeys.summary(),
    queryFn: async () => (await api()).getSummary(),
    enabled,
    refetchInterval: SUMMARY_REFRESH_MS,
  });

export const useCaseList = (query: CaseListQuery) =>
  useQuery({
    queryKey: moderationKeys.cases(query),
    queryFn: async () => (await api()).listCases(query),
    placeholderData: keepPreviousData,
  });

export const useAssignees = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: moderationKeys.assignees(),
    queryFn: async () => (await api()).listAssignees(),
    enabled,
    staleTime: 5 * 60_000,
  });

export const useCase = (id: string) =>
  useQuery({
    queryKey: moderationKeys.case(id),
    queryFn: async () => (await api()).getCase(id),
  });

/** The reported messages while access is open; never retried (403 means access ended). */
export const useCaseMessages = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: moderationKeys.messages(id),
    queryFn: async () => (await api()).getMessages(id),
    enabled,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });

export const useBlocksSummary = () =>
  useQuery({
    queryKey: moderationKeys.blocksSummary(),
    queryFn: async () => (await api()).getBlocksSummary(),
  });

export const useSeveralBlocks = (query: BlockListQuery, enabled: boolean) =>
  useQuery({
    queryKey: moderationKeys.blocks(query),
    queryFn: async () => (await api()).listSeveralBlocks(query),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useBlockList = (query: BlockListQuery, enabled: boolean) =>
  useQuery({
    queryKey: moderationKeys.blocks(query),
    queryFn: async () => (await api()).listBlocks(query),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useHistorySummary = () =>
  useQuery({
    queryKey: moderationKeys.historySummary(),
    queryFn: async () => (await api()).getHistorySummary(),
  });

export const useDecisionList = (query: DecisionListQuery, enabled: boolean) =>
  useQuery({
    queryKey: moderationKeys.decisions(query),
    queryFn: async () => (await api()).listDecisions(query),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useAppealList = (query: AppealListQuery, enabled: boolean) =>
  useQuery({
    queryKey: moderationKeys.appeals(query),
    queryFn: async () => (await api()).listAppeals(query),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useUserModeration = (userId: string) =>
  useQuery({
    queryKey: moderationKeys.user(userId),
    queryFn: async () => (await api()).getUserModeration(userId),
  });

/** Refresh every moderation list and total, keeping the case detail just written. */
function refreshAround(queryClient: QueryClient, detail?: CaseDetail) {
  if (detail) queryClient.setQueryData(moderationKeys.case(detail.id), detail);
  void queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey;
      if (key[0] !== 'moderation') return false;
      if (key[1] === 'messages') return false;
      return !(detail && key[1] === 'case' && key[2] === detail.id);
    },
  });
}

function useCaseChange<TInput>(run: (input: TInput) => Promise<CaseDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (detail) => refreshAround(queryClient, detail),
  });
}

export const useAssignCase = () =>
  useCaseChange(async ({ id, administratorId }: { id: string; administratorId: string }) =>
    (await api()).assign(id, administratorId),
  );

export const useEscalateCase = () =>
  useCaseChange(async ({ id, reason }: { id: string; reason: string }) =>
    (await api()).escalate(id, reason),
  );

export const useSendBackCase = () =>
  useCaseChange(async ({ id, advice }: { id: string; advice: string }) =>
    (await api()).sendBack(id, advice),
  );

export const useCloseCase = () => useCaseChange(async (id: string) => (await api()).close(id));

export const useDecideCase = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: DecisionInput }) =>
      (await api()).decide(id, input),
    onSuccess: (result) => {
      if (!('challenge' in result)) refreshAround(queryClient, result);
    },
  });
};

export const useConfirmChallenge = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ challengeId, code }: { challengeId: string; code: string }) =>
      (await api()).confirmChallenge(challengeId, code),
    onSuccess: (result) => {
      if ('case' in result) refreshAround(queryClient, result.case);
    },
  });
};

export const useResendChallenge = () =>
  useMutation({
    mutationFn: async (challengeId: string) => (await api()).resendChallenge(challengeId),
  });

export const useRequestMessageAccess = () =>
  useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await api()).requestMessageAccess(id, reason),
  });

export const useEndMessageAccess = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api()).endMessageAccess(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: moderationKeys.messages(id) });
      void queryClient.invalidateQueries({ queryKey: moderationKeys.case(id) });
    },
  });
};

export const useReportFromBlock = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ReportFromBlockInput) => (await api()).reportFromBlock(input),
    onSuccess: () => refreshAround(queryClient),
  });
};

export const useAnswerAppeal = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, answer }: { id: string; answer: AppealAnswer }) =>
      (await api()).answerAppeal(id, answer),
    onSuccess: () => refreshAround(queryClient),
  });
};
