import type { Candidate } from '@/features/authentication/api/contract';
import { ApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { visibleSignInProviders } from '@/features/settings/lib/sign-in-rows';
import {
  ACCOUNT_ERROR_CODES as CODES,
  CALENDAR_PROVIDERS,
  DEFAULT_ACCOUNT_PREFERENCES,
  type Account,
  type AccountApi,
  type AccountPreferences,
  type CalendarConnection,
  type CalendarProvider,
  type DataExport,
  type DeviceSession,
  type LinkedAccount,
  type PendingEmail,
  type TwoStepStatus,
} from '@/features/settings/api/account/contract';

/**
 * Development and sample stand-in for the account settings API (tests only, and
 * builds without an API): in memory for the page load, starting from the signed-in candidate
 * (or the sample's Daniel Ubani). The seeded password is Password123. Connecting Google or
 * Apple succeeds after the pop-up's usual wait; a requested data file is ready a few seconds
 * later and downloads as a small JSON file. `/confirm-email?token=sample` confirms a change
 * even after a reload; `token=expired` shows the expired link.
 *
 * Two-step verification (sample): any 6-digit code works except 000000, which shows the
 * wrong-code state. The recovery codes are always the same sample set.
 *
 * Language & region (sample): kept in memory for the page load, from the app's defaults.
 *
 * Calendars (sample): Connect connects at once, without leaving the page, and Disconnect
 * disconnects. Nothing is written to any calendar.
 */

const SEEDED_PASSWORD = 'Password123';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const EXPORT_READY_AFTER_MS = 4_000;
const SAMPLE_EXPORT_BYTES = 48_213;
/** The sample key (base32) and the codes it "makes". */
const SAMPLE_TWO_STEP_SECRET = 'K7QF2M5LXW4C3RTPK7QF2M5LXW4C3RTP';
const WRONG_SAMPLE_CODE = '000000';
export const SAMPLE_RECOVERY_CODES = [
  'k7m2q-x9p4t',
  'a3h8w-r2n6v',
  'p5c9d-m7x2k',
  'w4t6b-h8q3n',
  'z2r7f-c5m9p',
  'd8n3x-t6w4h',
  'q9v2m-k3p7c',
  'h6b4t-x2r8w',
  'm3x7p-v9c5d',
  'r8w2k-n4h6q',
];

export type MockAccountOptions = {
  latencyMs?: number;
  /** How long the provider pop-up "takes". */
  popupMs?: number;
  now?: () => Date;
  /** False: an account that only logs in with Google (connected). */
  hasPassword?: boolean;
};

const SAMPLE_CANDIDATE: Candidate = {
  id: '0192f0c4-0000-7000-8000-000000000001',
  email: 'daniel.ubani@nhs.net',
  firstName: 'Daniel',
  lastName: 'Ubani',
  emailVerified: true,
  onboardingCompleted: true,
  homeIntroSeen: true,
  plan: 'plus',
};

function fail(status: number, code: string, message: string, meta: Record<string, unknown> = {}) {
  return new ApiError({ status, code, message, meta, requestId: crypto.randomUUID() });
}

/** The same reading of a number as the API, enough for believable answers. */
export function mockE164(typed: string, homeCountry: string | null): string | null {
  const digits = typed.replace(/\D/g, '');
  if (!/^[+\d\s().-]+$/.test(typed.trim())) return null;
  if (typed.trim().startsWith('+'))
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (homeCountry === 'GB' && digits.startsWith('0') && digits.length === 11) {
    return `+44${digits.slice(1)}`;
  }
  return null;
}

export function createMockAccountApi({
  latencyMs = 600,
  popupMs = 2_500,
  now = () => new Date(),
  hasPassword = true,
}: MockAccountOptions = {}): AccountApi {
  const wait = (ms = latencyMs) =>
    ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
  const at = (offsetMs: number) => new Date(now().getTime() + offsetMs).toISOString();

  const candidate = useSessionStore.getState().session?.candidate ?? SAMPLE_CANDIDATE;
  let account: Account = {
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    email: candidate.email,
    emailVerified: candidate.emailVerified,
    mobile: null,
    homeCountry: 'GB',
    pendingEmail: null,
    hasPassword,
    passwordChangedAt: hasPassword ? '2026-09-12T08:00:00.000Z' : null,
    candidate,
  };
  let devices: DeviceSession[] = [
    {
      id: 'mock-this-device',
      device: 'Chrome on macOS',
      kind: 'DESKTOP',
      location: 'London, GB',
      signedInAt: at(-6 * DAY_MS),
      lastActiveAt: at(0),
      isActiveNow: true,
      isCurrent: true,
    },
    {
      id: 'mock-iphone',
      device: 'Safari on iPhone',
      kind: 'MOBILE',
      location: 'London, GB',
      signedInAt: at(-20 * DAY_MS),
      lastActiveAt: at(-3 * 60 * MINUTE_MS),
      isActiveNow: false,
      isCurrent: false,
    },
    {
      id: 'mock-windows',
      device: 'Edge on Windows',
      kind: 'DESKTOP',
      location: 'Manchester, GB',
      signedInAt: at(-30 * DAY_MS),
      lastActiveAt: at(-4 * DAY_MS),
      isActiveNow: false,
      isCurrent: false,
    },
  ];
  let linked: LinkedAccount[] = hasPassword
    ? []
    : [
        {
          id: 'mock-google',
          provider: 'google',
          email: candidate.email,
          linkedAt: at(-30 * DAY_MS),
          lastUsedAt: at(-DAY_MS),
        },
      ];
  let exportState: DataExport = {
    status: 'none',
    requestedAt: null,
    readyAt: null,
    expiresAt: null,
    sizeBytes: null,
    nextRequestAt: null,
    download: null,
  };

  const save = (patch: Partial<Account>) => {
    account = { ...account, ...patch };
    account = {
      ...account,
      candidate: {
        ...account.candidate,
        firstName: account.firstName,
        lastName: account.lastName,
        email: account.email,
      },
    };
    return account;
  };
  const methods = () => ({
    email: account.email,
    hasPassword: account.hasPassword,
    linked,
    providers: visibleSignInProviders(linked),
  });
  const notConnected = (provider: CalendarProvider): CalendarConnection => ({
    provider,
    available: true,
    status: 'not_connected',
    accountEmail: null,
    connectedAt: null,
    lastSyncedAt: null,
    problem: null,
  });
  let calendars: CalendarConnection[] = CALENDAR_PROVIDERS.map(notConnected);
  const saveCalendar = (connection: CalendarConnection) => {
    calendars = calendars.map((entry) =>
      entry.provider === connection.provider ? connection : entry,
    );
    return connection;
  };
  const pending = (email: string): PendingEmail => ({
    email,
    sentAt: at(0),
    expiresAt: at(DAY_MS),
    resendAvailableAt: at(MINUTE_MS),
  });
  const checkPassword = (password: string | undefined) => {
    if (password !== SEEDED_PASSWORD) {
      throw fail(403, CODES.passwordIncorrect, 'Password is incorrect.');
    }
  };

  /** The prepared file turns ready a few seconds after the request. */
  const currentExport = (): DataExport => {
    if (exportState.status !== 'preparing' || !exportState.requestedAt) return exportState;
    const requested = new Date(exportState.requestedAt).getTime();
    if (now().getTime() - requested < EXPORT_READY_AFTER_MS) return exportState;
    const file = JSON.stringify(
      { format: 'studipod-data-export', account: { email: account.email } },
      null,
      2,
    );
    const url =
      typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(new Blob([file], { type: 'application/json' }))
        : 'https://files.studipod.test/data-exports/sample.json';
    exportState = {
      ...exportState,
      status: 'ready',
      readyAt: at(0),
      expiresAt: at(7 * DAY_MS),
      sizeBytes: SAMPLE_EXPORT_BYTES,
      download: { url, expiresAt: at(15 * MINUTE_MS) },
    };
    return exportState;
  };

  let preferences: AccountPreferences = { ...DEFAULT_ACCOUNT_PREFERENCES };

  let twoStep: TwoStepStatus = { enabled: false, enabledAt: null, recoveryCodesLeft: 0 };
  let usedRecoveryCodes = new Set<string>();
  const normaliseRecovery = (code: string) => code.toLowerCase().replace(/[\s-]/g, '');
  /** A code from the "app" or an unused recovery code, as the API checks them. */
  const checkSecondFactor = (proof: { code?: string; recoveryCode?: string }) => {
    if (proof.code) {
      if (/^\d{6}$/.test(proof.code) && proof.code !== WRONG_SAMPLE_CODE) return;
    } else if (proof.recoveryCode) {
      const typed = normaliseRecovery(proof.recoveryCode);
      const match = SAMPLE_RECOVERY_CODES.find(
        (code) => normaliseRecovery(code) === typed && !usedRecoveryCodes.has(code),
      );
      if (match) {
        usedRecoveryCodes = new Set([...usedRecoveryCodes, match]);
        return;
      }
    } else {
      throw fail(400, CODES.twoStepConfirmationRequired, 'Enter a code.', { needs: 'code' });
    }
    throw fail(400, CODES.twoStepCodeIncorrect, 'That code isn’t right.', {
      attemptsRemaining: 4,
    });
  };
  const freshCodes = () => {
    usedRecoveryCodes = new Set();
    return { recoveryCodes: [...SAMPLE_RECOVERY_CODES], generatedAt: at(0) };
  };

  return {
    async getAccount() {
      await wait();
      return account;
    },
    async updateAccount(change) {
      await wait();
      const patch: Partial<Account> = {};
      if (change.firstName !== undefined) patch.firstName = change.firstName.trim();
      if (change.lastName !== undefined) patch.lastName = change.lastName.trim();
      if (change.mobile !== undefined) {
        const typed = change.mobile?.trim() ?? '';
        if (typed) {
          const e164 = mockE164(typed, account.homeCountry);
          if (!e164) {
            throw fail(400, CODES.mobileInvalid, 'Enter a mobile number with its country code.');
          }
          patch.mobile = e164;
        } else {
          patch.mobile = null;
        }
      }
      return save(patch);
    },
    async requestEmailChange({ newEmail, password }) {
      await wait();
      if (!account.hasPassword) {
        throw fail(409, CODES.emailChangeNeedsPassword, 'Set a password first.');
      }
      const email = newEmail.trim().toLowerCase();
      if (email === account.email.toLowerCase()) {
        throw fail(400, CODES.emailUnchanged, 'That’s already your email.');
      }
      checkPassword(password);
      if (email.startsWith('taken@')) {
        throw fail(409, CODES.emailAlreadyRegistered, 'This email already has an account.');
      }
      save({ pendingEmail: pending(email) });
      return account.pendingEmail as PendingEmail;
    },
    async resendEmailChange() {
      await wait();
      const current = account.pendingEmail;
      if (!current) throw fail(404, CODES.noEmailChange, 'There’s no email change waiting.');
      if (new Date(current.resendAvailableAt) > now()) {
        throw fail(429, CODES.resendTooSoon, 'Wait a moment before sending another link.', {
          resendAvailableAt: current.resendAvailableAt,
        });
      }
      save({ pendingEmail: pending(current.email) });
      return account.pendingEmail as PendingEmail;
    },
    async cancelEmailChange() {
      await wait();
      if (!account.pendingEmail) {
        throw fail(404, CODES.noEmailChange, 'There’s no email change waiting.');
      }
      save({ pendingEmail: null });
    },
    async confirmEmailChange(token) {
      await wait();
      // A fresh page has nothing waiting: the token "sample" stands for a link from an email.
      const [local] = account.email.split('@');
      const next =
        account.pendingEmail?.email ?? (token === 'sample' ? `${local ?? 'you'}@gmail.com` : null);
      if (!next || token === 'expired') {
        throw fail(410, CODES.linkInvalid, 'This link has expired or was already used.');
      }
      const ended = devices.filter((device) => !device.isCurrent).length;
      devices = devices.filter((device) => device.isCurrent);
      save({ email: next, emailVerified: true, pendingEmail: null });
      return { email: next, sessionsEnded: ended };
    },
    async changePassword({ currentPassword, newPassword }) {
      await wait();
      if (!account.hasPassword) throw fail(409, CODES.noPassword, 'This account has no password.');
      checkPassword(currentPassword);
      if (newPassword === currentPassword) {
        throw fail(400, CODES.passwordReused, 'Choose a password you aren’t using now.');
      }
      const ended = devices.filter((device) => !device.isCurrent).length;
      devices = devices.filter((device) => device.isCurrent);
      const changedAt = at(0);
      save({ passwordChangedAt: changedAt });
      return { passwordChangedAt: changedAt, sessionsEnded: ended };
    },
    async sendSetPasswordLink() {
      await wait();
    },
    async listDevices() {
      await wait();
      return devices;
    },
    async logOutDevice(id) {
      await wait();
      if (devices.some((device) => device.id === id && device.isCurrent)) {
        throw fail(409, CODES.currentSession, 'This is the device you’re using.');
      }
      devices = devices.filter((device) => device.id !== id);
    },
    async logOutOtherDevices() {
      await wait();
      const ended = devices.filter((device) => !device.isCurrent).length;
      devices = devices.filter((device) => device.isCurrent);
      return { ended };
    },
    async signInMethods() {
      await wait();
      return methods();
    },
    async connect(provider, signal) {
      await wait(popupMs);
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (linked.some((entry) => entry.provider === provider)) return methods();
      if (linked.length > 0) {
        throw fail(409, CODES.otherProviderLinked, 'Your account already logs in another way.');
      }
      const [local] = account.email.split('@');
      linked = [
        ...linked,
        {
          id: `mock-${provider}`,
          provider,
          email:
            provider === 'google'
              ? `${local ?? 'you'}@gmail.com`
              : 'x7k2q9mz4p@privaterelay.appleid.com',
          linkedAt: at(0),
          lastUsedAt: at(0),
        },
      ];
      return methods();
    },
    async disconnect(id) {
      await wait();
      if (!account.hasPassword && linked.length <= 1) {
        throw fail(409, CODES.lastSignInMethod, 'This is your only way to log in.');
      }
      linked = linked.filter((entry) => entry.id !== id);
      return methods();
    },
    async dataExport() {
      await wait();
      return currentExport();
    },
    async requestDataExport() {
      await wait();
      const latest = currentExport();
      if (latest.nextRequestAt && new Date(latest.nextRequestAt) > now()) {
        throw fail(429, CODES.dataExportTooSoon, 'You can ask for your data once a day.', {
          nextRequestAt: latest.nextRequestAt,
        });
      }
      exportState = {
        status: 'preparing',
        requestedAt: at(0),
        readyAt: null,
        expiresAt: null,
        sizeBytes: null,
        nextRequestAt: at(DAY_MS),
        download: null,
      };
      return exportState;
    },
    async twoStepStatus() {
      await wait();
      return twoStep;
    },
    async startTwoStepSetup() {
      await wait();
      if (twoStep.enabled) throw fail(409, CODES.twoStepAlreadyOn, 'Two-step is already on.');
      const label = encodeURIComponent(`StudiPod:${account.email}`);
      return {
        secret: SAMPLE_TWO_STEP_SECRET,
        otpauthUri: `otpauth://totp/${label}?secret=${SAMPLE_TWO_STEP_SECRET}&issuer=StudiPod&algorithm=SHA1&digits=6&period=30`,
        expiresAt: at(15 * MINUTE_MS),
      };
    },
    async confirmTwoStepSetup(code) {
      await wait();
      if (twoStep.enabled) throw fail(409, CODES.twoStepAlreadyOn, 'Two-step is already on.');
      checkSecondFactor({ code });
      const codes = freshCodes();
      twoStep = { enabled: true, enabledAt: at(0), recoveryCodesLeft: codes.recoveryCodes.length };
      return { ...codes, enabledAt: twoStep.enabledAt ?? at(0) };
    },
    async regenerateRecoveryCodes(proof) {
      await wait();
      if (!twoStep.enabled) throw fail(409, CODES.twoStepNotOn, 'Two-step is off.');
      if (proof.code) checkSecondFactor({ code: proof.code });
      else if (proof.password !== undefined && account.hasPassword) checkPassword(proof.password);
      else {
        throw fail(400, CODES.twoStepConfirmationRequired, 'Enter a code or your password.', {
          needs: account.hasPassword ? 'code-or-password' : 'code',
        });
      }
      const codes = freshCodes();
      twoStep = { ...twoStep, recoveryCodesLeft: codes.recoveryCodes.length };
      return codes;
    },
    async turnOffTwoStep(proof) {
      await wait();
      if (!twoStep.enabled) throw fail(409, CODES.twoStepNotOn, 'Two-step is off.');
      if (!proof.code && !proof.recoveryCode) {
        throw fail(400, CODES.twoStepConfirmationRequired, 'Enter a code.', { needs: 'code' });
      }
      if (account.hasPassword) checkPassword(proof.password ?? '');
      checkSecondFactor(proof);
      twoStep = { enabled: false, enabledAt: null, recoveryCodesLeft: 0 };
      return twoStep;
    },
    async calendarConnections() {
      await wait();
      return calendars;
    },
    async connectCalendar(provider) {
      await wait();
      const current = calendars.find((entry) => entry.provider === provider);
      if (current?.status === 'connected') {
        throw fail(409, CODES.calendarAlreadyConnected, 'This calendar is already connected.');
      }
      const [local] = account.email.split('@');
      const connection = saveCalendar({
        provider,
        available: true,
        status: 'connected',
        accountEmail: `${local ?? 'you'}@gmail.com`,
        connectedAt: at(0),
        lastSyncedAt: at(0),
        problem: null,
      });
      return { kind: 'connected', connection };
    },
    async disconnectCalendar(provider) {
      await wait();
      return saveCalendar(notConnected(provider));
    },
    async preferences() {
      await wait();
      return preferences;
    },
    async updatePreferences(change) {
      await wait();
      preferences = { ...preferences, ...change, updatedAt: at(0) };
      return preferences;
    },
    async saveCookieChoices(choices) {
      await wait();
      preferences = { ...preferences, cookies: { ...choices }, consentUpdatedAt: at(0) };
      return preferences;
    },
  };
}
