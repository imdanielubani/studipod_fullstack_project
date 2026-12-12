import type { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  MODERATION_ENDPOINTS as E,
  accessRequestSchema,
  appealPageSchema,
  appealRowSchema,
  assigneesSchema,
  blockPageSchema,
  blocksSummarySchema,
  caseDetailSchema,
  caseMessagesSchema,
  casePageSchema,
  caseRowSchema,
  challengeSchema,
  confirmResultSchema,
  decisionPageSchema,
  decisionResultSchema,
  historySummarySchema,
  severalPageSchema,
  summarySchema,
  userModerationSchema,
  type ModerationApi,
} from './contract';

type Method = 'GET' | 'POST' | 'DELETE';

/** ModerationApi backed by the StudiPod REST API. Every call carries the access token. */
export function createHttpModerationApi(http: HttpClient): ModerationApi {
  const call = <T extends z.ZodType>(
    path: string,
    schema: T,
    method: Method = 'GET',
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });

  return {
    getSummary: () => call(E.summary, summarySchema),
    listCases: (query) => call(E.cases(query), casePageSchema),
    listAssignees: () => call(E.assignees, assigneesSchema),
    getCase: (id) => call(E.case(id), caseDetailSchema),
    assign: (id, administratorId) =>
      call(E.assign(id), caseDetailSchema, 'POST', { administratorId }),
    escalate: (id, reason) => call(E.escalate(id), caseDetailSchema, 'POST', { reason }),
    sendBack: (id, advice) => call(E.sendBack(id), caseDetailSchema, 'POST', { advice }),
    decide: (id, input) => call(E.decide(id), decisionResultSchema, 'POST', input),
    close: (id) => call(E.close(id), caseDetailSchema, 'POST'),
    confirmChallenge: (challengeId, code) =>
      call(E.confirm(challengeId), confirmResultSchema, 'POST', { code }),
    resendChallenge: (challengeId) => call(E.resend(challengeId), challengeSchema, 'POST'),
    requestMessageAccess: (id, reason) =>
      call(E.messageAccess(id), accessRequestSchema, 'POST', { reason }),
    getMessages: (id) => call(E.messages(id), caseMessagesSchema),
    endMessageAccess: async (id) => {
      await http.request(E.messageAccess(id), { method: 'DELETE', authenticated: true });
    },
    getBlocksSummary: () => call(E.blocksSummary, blocksSummarySchema),
    listSeveralBlocks: (query) => call(E.blocks({ ...query, tab: 'several' }), severalPageSchema),
    listBlocks: (query) => call(E.blocks({ ...query, tab: 'all' }), blockPageSchema),
    reportFromBlock: (input) => call(E.reportFromBlock, caseRowSchema, 'POST', input),
    getHistorySummary: () => call(E.historySummary, historySummarySchema),
    listDecisions: (query) => call(E.decisions(query), decisionPageSchema),
    listAppeals: (query) => call(E.appeals(query), appealPageSchema),
    answerAppeal: (id, answer) => call(E.answerAppeal(id), appealRowSchema, 'POST', answer),
    getUserModeration: (id) => call(E.userModeration(id), userModerationSchema),
  };
}
