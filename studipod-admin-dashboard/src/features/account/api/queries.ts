'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionStore } from '@/features/authentication/session/session-store';

import type { AccountProfile, ProfileUpdate } from './contract';
import { loadAccountApi } from './index';

/** Query keys for the signed-in administrator's own account. */
export const accountKeys = {
  all: ['account'] as const,
  profile: () => [...accountKeys.all, 'profile'] as const,
  sessions: () => [...accountKeys.all, 'sessions'] as const,
  activity: () => [...accountKeys.all, 'sign-in-activity'] as const,
};

export function useAccountProfile() {
  return useQuery({
    queryKey: accountKeys.profile(),
    queryFn: async () => (await loadAccountApi()).getProfile(),
  });
}

export function useAccountSessions() {
  return useQuery({
    queryKey: accountKeys.sessions(),
    queryFn: async () => (await loadAccountApi()).listSessions(),
  });
}

export function useSignInActivity() {
  return useQuery({
    queryKey: accountKeys.activity(),
    queryFn: async () => (await loadAccountApi()).listSignInActivity(),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (update: ProfileUpdate) => (await loadAccountApi()).updateProfile(update),
    onSuccess: (profile) => queryClient.setQueryData(accountKeys.profile(), profile),
  });
}

export function useSignOutSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) => (await loadAccountApi()).signOutSession(sessionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountKeys.sessions() }),
  });
}

export function useSignOutOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).signOutOtherSessions(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountKeys.sessions() }),
  });
}

export function useReportSignInEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => (await loadAccountApi()).reportSignInEvent(eventId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: accountKeys.activity() }),
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) =>
      (await loadAccountApi()).changePassword(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.all }),
  });
}

/** The sidebar and account menu read the session, so they show the new photo at once. */
function showPhotoInSession(photoUrl: string | null) {
  useSessionStore.setState((state) =>
    state.administrator ? { administrator: { ...state.administrator, photoUrl } } : {},
  );
}

export function useUploadPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (photo: File) => (await loadAccountApi()).uploadPhoto(photo),
    onSuccess: (profile) => {
      queryClient.setQueryData(accountKeys.profile(), profile);
      showPhotoInSession(profile.photoUrl ?? null);
    },
  });
}

export function useRemovePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await loadAccountApi()).removePhoto(),
    onSuccess: () => {
      queryClient.setQueryData<AccountProfile>(accountKeys.profile(), (profile) =>
        profile ? { ...profile, photoUrl: null } : profile,
      );
      showPhotoInSession(null);
    },
  });
}
