import { z } from 'zod';

import { withAccessToken } from '@/features/authentication/api/session-request';
import { ApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';

import type {
  DirectoryExam,
  DirectoryExamDetail,
  DirectoryQuery,
  ExamFilters,
  ExamsApi,
  MyExam,
} from './contract';

const enc = encodeURIComponent;

/** Exam directory and My exams routes of studipod-backend, relative to NEXT_PUBLIC_API_URL. */
export const EXAMS_ENDPOINTS = {
  filters: '/exams/filters',
  directory: ({ q, category, country }: DirectoryQuery) => {
    const params = new URLSearchParams();
    if (q?.trim()) params.set('q', q.trim());
    if (category) params.set('category', category);
    if (country) params.set('country', country);
    const search = params.toString();
    return search ? `/exams?${search}` : '/exams';
  },
  directoryExam: (id: string) => `/exams/${enc(id)}`,
  myExams: '/me/exams',
  myExam: (id: string) => `/me/exams/${enc(id)}`,
  subjects: (id: string) => `/me/exams/${enc(id)}/subjects`,
  requests: '/catalogue/exams/requests',
} as const;

const myExamSchema: z.ZodType<MyExam> = z.object({
  id: z.string(),
  name: z.string(),
  countryCode: z.string(),
  countryName: z.string(),
  categoryId: z.string().nullable(),
  categoryName: z.string().nullable(),
  organisation: z.string(),
  isPrimary: z.boolean(),
  isListed: z.boolean(),
  examMonth: z.string().nullable(),
  examDays: z.array(z.string()),
  subjects: z.array(z.string()),
  weakAreas: z.array(z.string()),
});

const directoryExamShape = {
  id: z.string(),
  name: z.string(),
  countryCode: z.string(),
  countryName: z.string(),
  categoryId: z.string().nullable(),
  categoryName: z.string().nullable(),
  organisation: z.string(),
  summary: z.string(),
  preparing: z.number().int().min(0),
  isInMyExams: z.boolean(),
};

const directoryExamSchema: z.ZodType<DirectoryExam> = z.object(directoryExamShape);

const directoryExamDetailSchema: z.ZodType<DirectoryExamDetail> = z.object({
  ...directoryExamShape,
  about: z.string(),
  covers: z.array(z.string()),
  usualMonths: z.array(z.number().int().min(1).max(12)),
  inTimezone: z.number().int().min(0).nullable(),
  myExam: myExamSchema.nullable(),
});

const filtersSchema: z.ZodType<ExamFilters> = z.object({
  categories: z.array(z.object({ id: z.string(), label: z.string() })),
  countries: z.array(z.object({ code: z.string(), name: z.string() })),
  defaultCategory: z.string().nullable(),
  homeCountry: z.string().nullable(),
});

export function createHttpExamsApi(baseUrl: string): ExamsApi {
  const authorized = <T>(
    path: string,
    options: {
      method: 'GET' | 'POST' | 'PUT' | 'DELETE';
      schema: z.ZodType<T> | null;
      body?: unknown;
    },
  ) =>
    withAccessToken(baseUrl, (accessToken) =>
      apiRequest(baseUrl, path, { ...options, accessToken }),
    );
  const get = <T>(path: string, schema: z.ZodType<T>) =>
    authorized(path, { method: 'GET', schema });

  return {
    getFilters: () => get(EXAMS_ENDPOINTS.filters, filtersSchema),

    listDirectory: (query) => get(EXAMS_ENDPOINTS.directory(query), z.array(directoryExamSchema)),

    getDirectoryExam: async (id) => {
      try {
        return await get(EXAMS_ENDPOINTS.directoryExam(id), directoryExamDetailSchema);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },

    listMyExams: () => get(EXAMS_ENDPOINTS.myExams, z.array(myExamSchema)),

    addMyExam: (examId) =>
      authorized(EXAMS_ENDPOINTS.myExams, {
        method: 'POST',
        schema: z.array(myExamSchema),
        body: { examId },
      }),

    removeMyExam: (examId) =>
      authorized(EXAMS_ENDPOINTS.myExam(examId), {
        method: 'DELETE',
        schema: z.array(myExamSchema),
      }),

    saveSubjects: (examId, { subjects, weakAreas }) =>
      authorized(EXAMS_ENDPOINTS.subjects(examId), {
        method: 'PUT',
        schema: myExamSchema,
        body: { subjects, weakAreas },
      }),

    requestExam: ({ country, name, details, category }) =>
      authorized(EXAMS_ENDPOINTS.requests, {
        method: 'POST',
        schema: null,
        body: { country, name, details, ...(category ? { category } : {}) },
      }),
  };
}
