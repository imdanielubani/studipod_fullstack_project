import { setHours, setMinutes, subDays, subHours } from 'date-fns';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import { MOCK_PASSWORD } from '../../authentication/api/mock-auth-api';
import { passwordRuleChecks } from '../../authentication/schemas/auth-schemas';

import {
  ACCOUNT_ERROR_CODES,
  PROFILE_PHOTO_RULES,
  type AccountApi,
  type AccountProfile,
  type AccountSession,
  type ProfileUpdate,
  type SignInEvent,
} from './contract';

/**
 * Development-only account API (NEXT_PUBLIC_AUTH_MOCK=true). Data lives in memory
 * for the page load. Sign in as one of these to see the other states:
 * - new.admin@studipod.com: profile not set up yet, only this device, no activity
 * - profile-error@studipod.com: the profile fails to load
 * - sessions-error@studipod.com: active sessions fail to load
 */
export const MOCK_ACCOUNT_EMAILS = {
  newAdmin: 'new.admin@studipod.com',
  profileError: 'profile-error@studipod.com',
  sessionsError: 'sessions-error@studipod.com',
} as const;

const DEFAULT_LATENCY_MS = 600;
const MAX_PASSWORD_ATTEMPTS = 5;

const iso = (date: Date | number) => new Date(date).toISOString();
const at = (daysAgo: number, hour: number, minute: number) =>
  setMinutes(setHours(subDays(new Date(), daysAgo), hour), minute);

function serverError(reference: string): ApiError {
  return new ApiError({
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong.',
    requestId: reference,
  });
}

type MockState = {
  profile: AccountProfile;
  sessions: AccountSession[];
  activity: SignInEvent[];
  passwordAttemptsLeft: number;
};

function signedInAdministrator() {
  const { administrator, currentSignIn } = useSessionStore.getState();
  return {
    email: administrator?.email ?? 'daniel.ubani@studipod.com',
    firstName: administrator?.firstName ?? 'Daniel',
    lastName: administrator?.lastName ?? 'Ubani',
    roles: administrator?.roles ?? ['super-admin'],
    signedInAt: currentSignIn ? Date.parse(currentSignIn.at) : Date.now(),
  };
}

function buildState(): MockState {
  const admin = signedInAdministrator();
  const isNewAdmin = admin.email === MOCK_ACCOUNT_EMAILS.newAdmin;
  const signedInAt = new Date(admin.signedInAt);

  const currentSession: AccountSession = {
    id: 'ses_current',
    device: { label: 'Chrome on Windows 11', kind: 'DESKTOP' },
    location: 'Lagos, NG',
    ipMasked: '102.89.•••.14',
    lastActiveAt: iso(Date.now()),
    isCurrent: true,
  };

  const profile: AccountProfile = {
    id: 'adm_01HV3QK9',
    email: admin.email,
    firstName: admin.firstName,
    lastName: admin.lastName,
    displayName: isNewAdmin ? null : `${admin.firstName} ${admin.lastName.charAt(0)}.`,
    jobTitle: isNewAdmin ? null : 'Platform Lead',
    phoneMasked: isNewAdmin ? null : '+234 803 ••• 4214',
    photoUrl: null,
    status: 'ACTIVE',
    roles: admin.roles,
    permissionCount: 52,
    sensitivePermissionCount: 9,
    memberSince: isNewAdmin ? iso(signedInAt) : iso(new Date(2026, 0, 12, 9, 30)),
    timeZone: 'Africa/Lagos',
    lastSignIn: { at: iso(signedInAt), location: 'Lagos' },
    password: { lastChangedAt: iso(subDays(new Date(), 42)), maxAgeDays: 90 },
  };

  if (isNewAdmin) {
    return { profile, sessions: [currentSession], activity: [], passwordAttemptsLeft: 5 };
  }

  return {
    profile,
    sessions: [
      currentSession,
      {
        id: 'ses_iphone',
        device: { label: 'Safari on iPhone 15', kind: 'MOBILE' },
        location: 'Lagos, NG',
        ipMasked: '197.210.•••.22',
        lastActiveAt: iso(subHours(new Date(), 2)),
        isCurrent: false,
      },
      {
        id: 'ses_edge',
        device: { label: 'Edge on Windows 10', kind: 'DESKTOP' },
        location: 'Abuja, NG',
        ipMasked: '105.112.•••.9',
        lastActiveAt: iso(subDays(new Date(), 3)),
        isCurrent: false,
      },
    ],
    activity: [
      {
        id: 'evt_signin_today',
        type: 'SIGN_IN_SUCCEEDED',
        at: iso(signedInAt),
        deviceLabel: 'Chrome on Windows 11',
        location: 'Lagos, NG',
        ipMasked: null,
        failureReason: null,
        otherSessionsSignedOut: null,
        reportedAt: null,
      },
      {
        id: 'evt_failed_yesterday',
        type: 'SIGN_IN_FAILED',
        at: iso(at(1, 22, 41)),
        deviceLabel: null,
        location: 'Ibadan, NG',
        ipMasked: '41.58.•••.7',
        failureReason: 'WRONG_PASSWORD',
        otherSessionsSignedOut: null,
        reportedAt: null,
      },
      {
        id: 'evt_signin_yesterday',
        type: 'SIGN_IN_SUCCEEDED',
        at: iso(at(1, 7, 55)),
        deviceLabel: 'Safari on iPhone 15',
        location: 'Lagos, NG',
        ipMasked: null,
        failureReason: null,
        otherSessionsSignedOut: null,
        reportedAt: null,
      },
    ],
    passwordAttemptsLeft: MAX_PASSWORD_ATTEMPTS - 1,
  };
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  const last = digits.slice(-4);
  const start = phone.trim().split(/\s+/).slice(0, 2).join(' ');
  return `${start} ••• ${last}`;
}

export function createMockAccountApi({ latencyMs = DEFAULT_LATENCY_MS } = {}): AccountApi {
  const delay = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, latencyMs));
  let state: MockState | null = null;
  let stateEmail: string | null = null;

  /** Fresh data for whoever is signed in now (signing in as someone else resets it). */
  const current = (): MockState => {
    const email = signedInAdministrator().email;
    if (!state || stateEmail !== email) {
      state = buildState();
      stateEmail = email;
    }
    return state;
  };

  return {
    async getProfile() {
      await delay();
      if (signedInAdministrator().email === MOCK_ACCOUNT_EMAILS.profileError) {
        throw serverError('err_7d21c');
      }
      return current().profile;
    },

    async updateProfile(update: ProfileUpdate) {
      await delay();
      const data = current();
      const { phone, ...rest } = update;
      data.profile = {
        ...data.profile,
        ...rest,
        ...(phone === undefined ? {} : { phoneMasked: phone ? maskPhone(phone) : null }),
      };
      return data.profile;
    },

    async listSessions() {
      await delay();
      if (signedInAdministrator().email === MOCK_ACCOUNT_EMAILS.sessionsError) {
        throw serverError('err_3a9f0');
      }
      return current().sessions;
    },

    async signOutSession(sessionId) {
      await delay();
      const data = current();
      data.sessions = data.sessions.filter(
        (session) => session.isCurrent || session.id !== sessionId,
      );
    },

    async signOutOtherSessions() {
      await delay();
      const data = current();
      const signedOutCount = data.sessions.filter((session) => !session.isCurrent).length;
      data.sessions = data.sessions.filter((session) => session.isCurrent);
      return { signedOutCount };
    },

    async listSignInActivity() {
      await delay();
      return current().activity;
    },

    async reportSignInEvent(eventId) {
      await delay();
      const data = current();
      data.activity = data.activity.map((event) =>
        event.id === eventId ? { ...event, reportedAt: iso(Date.now()) } : event,
      );
    },

    async changePassword({ currentPassword, newPassword }) {
      await delay();
      const data = current();
      if (data.passwordAttemptsLeft <= 0) {
        throw new ApiError({
          status: 423,
          code: ACCOUNT_ERROR_CODES.accountLocked,
          message: 'Too many attempts.',
          meta: { lockedUntil: iso(Date.now() + 15 * 60_000) },
        });
      }
      if (currentPassword !== MOCK_PASSWORD) {
        data.passwordAttemptsLeft -= 1;
        throw new ApiError({
          status: 400,
          code: ACCOUNT_ERROR_CODES.invalidCredentials,
          message: 'Current password is incorrect.',
          meta: { attemptsRemaining: data.passwordAttemptsLeft },
        });
      }
      const checks = passwordRuleChecks(newPassword, data.profile.email);
      if (!checks.minLength || !checks.hasUppercase || !checks.hasSpecialCharacter) {
        throw new ApiError({
          status: 422,
          code: ACCOUNT_ERROR_CODES.passwordPolicy,
          message: 'The password does not meet the policy.',
          meta: {
            rule: !checks.minLength
              ? 'TOO_SHORT'
              : !checks.hasUppercase
                ? 'NO_UPPERCASE'
                : 'NO_SPECIAL_CHARACTER',
          },
        });
      }

      const otherSessionsSignedOut = data.sessions.filter((session) => !session.isCurrent).length;
      const now = iso(Date.now());
      data.passwordAttemptsLeft = MAX_PASSWORD_ATTEMPTS;
      data.sessions = data.sessions.filter((session) => session.isCurrent);
      data.profile = {
        ...data.profile,
        password: { ...data.profile.password, lastChangedAt: now },
      };
      data.activity = [
        {
          id: `evt_password_${Date.now()}`,
          type: 'PASSWORD_CHANGED',
          at: now,
          deviceLabel: 'Chrome on Windows 11',
          location: 'Lagos, NG',
          ipMasked: null,
          failureReason: null,
          otherSessionsSignedOut,
          reportedAt: null,
        },
        ...data.activity,
      ];
      return { otherSessionsSignedOut };
    },

    async uploadPhoto(photo) {
      await delay();
      if (photo.size > PROFILE_PHOTO_RULES.maxBytes) {
        throw new ApiError({
          status: 413,
          code: ACCOUNT_ERROR_CODES.photoTooLarge,
          message: 'This photo is too large.',
          meta: { maxBytes: PROFILE_PHOTO_RULES.maxBytes },
        });
      }
      if (!(PROFILE_PHOTO_RULES.acceptedTypes as ReadonlyArray<string>).includes(photo.type)) {
        throw new ApiError({
          status: 422,
          code: ACCOUNT_ERROR_CODES.photoInvalid,
          message: 'Use a JPG, PNG or WebP image.',
          meta: { reason: 'UNSUPPORTED_FORMAT' },
        });
      }
      const data = current();
      data.profile = { ...data.profile, photoUrl: await readAsDataUrl(photo) };
      return data.profile;
    },

    async removePhoto() {
      await delay();
      const data = current();
      data.profile = { ...data.profile, photoUrl: null };
    },
  };
}

/** The mock keeps photos in memory as data URLs. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}
