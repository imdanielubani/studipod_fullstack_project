'use client';

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import type { RoleInput, RoleListQuery, RolePage } from './contract';
import { loadRolesApi } from './index';

/** Query keys for the roles screens. */
export const rolesKeys = {
  all: ['roles'] as const,
  lists: () => [...rolesKeys.all, 'list'] as const,
  list: (query: RoleListQuery) => [...rolesKeys.lists(), query] as const,
  /** Role pickers: every page for one search (under lists, so saves refresh them). */
  picker: (search: string) => [...rolesKeys.lists(), 'picker', search] as const,
  role: (id: string) => [...rolesKeys.all, 'role', id] as const,
  catalogue: () => [...rolesKeys.all, 'catalogue'] as const,
};

const HOUR_MS = 3_600_000;

export const useRoleList = (query: RoleListQuery, enabled = true) =>
  useQuery({
    queryKey: rolesKeys.list(query),
    queryFn: async () => (await loadRolesApi()).listRoles(query),
    placeholderData: keepPreviousData,
    enabled,
  });

/** The first page of roles (the administrators list's role filter). */
export const useAllRoles = (enabled = true) => useRoleList({ search: '', page: 1 }, enabled);

/** The page after this one, or undefined when this page reaches the total. */
export const nextRolePage = (last: RolePage): number | undefined =>
  last.page * last.pageSize < last.total ? last.page + 1 : undefined;

/** Role pickers: pages of roles matching `search`, loaded one at a time. */
export const useRolePickerPages = (search: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: rolesKeys.picker(search),
    queryFn: async ({ pageParam }) => (await loadRolesApi()).listRoles({ search, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: nextRolePage,
    placeholderData: keepPreviousData,
    enabled,
  });

export const useRole = (id: string, enabled = true) =>
  useQuery({
    queryKey: rolesKeys.role(id),
    queryFn: async () => (await loadRolesApi()).getRole(id),
    enabled,
  });

/** The permission catalogue, grouped by module. It only changes with a release. */
export const usePermissionCatalogue = (enabled = true) =>
  useQuery({
    queryKey: rolesKeys.catalogue(),
    queryFn: async () => (await loadRolesApi()).getCatalogue(),
    staleTime: HOUR_MS,
    enabled,
  });

export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RoleInput) => (await loadRolesApi()).createRole(input),
    onSuccess: (role) => {
      queryClient.setQueryData(rolesKeys.role(role.id), role);
      void queryClient.invalidateQueries({ queryKey: rolesKeys.lists() });
    },
  });
}

/** Step 1 of saving a role: emails a code (confirmed with the team code dialog). */
export function useUpdateRole() {
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: RoleInput & { reason: string } }) =>
      (await loadRolesApi()).updateRole(id, input),
  });
}

/** Step 1 of deleting a role: emails a code. */
export function useDeleteRole() {
  return useMutation({
    mutationFn: async ({
      id,
      reason,
      reassignToRoleId,
    }: {
      id: string;
      reason: string;
      reassignToRoleId: string | null;
    }) => (await loadRolesApi()).deleteRole(id, { reason, reassignToRoleId }),
  });
}
