'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import type { AuditFilters, AuditListQuery } from './contract';
import { loadAuditApi } from './index';

/** Query keys for the audit log screens. */
export const auditKeys = {
  all: ['audit-logs'] as const,
  lists: () => [...auditKeys.all, 'list'] as const,
  list: (query: AuditListQuery) => [...auditKeys.lists(), query] as const,
  filters: () => [...auditKeys.all, 'filters'] as const,
  event: (id: string) => [...auditKeys.all, 'event', id] as const,
};

/** One page of events. The previous page stays on screen while the next one loads. */
export const useAuditList = (query: AuditListQuery, enabled = true) =>
  useQuery({
    queryKey: auditKeys.list(query),
    queryFn: async () => (await loadAuditApi()).listEvents(query),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Areas, target kinds and the administrators who appear in the log, for the filters. */
export const useAuditFilterOptions = (enabled = true) =>
  useQuery({
    queryKey: auditKeys.filters(),
    queryFn: async () => (await loadAuditApi()).getFilterOptions(),
    staleTime: 5 * 60_000,
    enabled,
  });

/** One event with its details. The log never changes, so it stays fresh. */
export const useAuditEvent = (id: string | null) =>
  useQuery({
    queryKey: auditKeys.event(id ?? ''),
    queryFn: async () => (await loadAuditApi()).getEvent(id ?? ''),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: id !== null,
  });

/** The filtered log as a CSV file, with its name and whether rows were left out. */
export const useExportAudit = () =>
  useMutation({
    mutationFn: async (filters: AuditFilters) => (await loadAuditApi()).exportCsv(filters),
  });
