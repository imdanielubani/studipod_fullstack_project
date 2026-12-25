import { ApiError } from '@/services/http/api-error';

import { reminderOrderProblem, setupProblems } from '@/features/notification-management/lib/rules';

import {
  DELIVERIES_PAGE_SIZE,
  DIGESTS_RULE_DEFAULTS,
  NOTIFICATION_ERROR_CODES as CODES,
  NOTIFICATION_LIMITS,
  SETUP_RANGES,
  SETUP_RULE_DEFAULTS,
  TEMPLATES_PAGE_SIZE,
  type AdminRef,
  type Channel,
  type DeliveryDetail,
  type DeliveryRow,
  type DigestsRule,
  type EditableChannel,
  type InactivityRule,
  type NotificationApi,
  type ReminderRules,
  type SessionRule,
  type SetupRule,
  type TemplateDetail,
  type TemplateRow,
} from '@/features/notification-management/api/contract';
import { createMockAnnouncements } from './mock-announcements';
import {
  ALWAYS_ON_EMAILS,
  CATALOGUE,
  DAY_MS,
  KEMI,
  ME,
  fieldsOf,
  personOf,
  sampleSentCount,
  seedDeliveries,
  type CatalogueEntry,
  type MockDelivery,
} from '@tests/fixtures/notification-management/mock-notification-data';

/**
 * Test-only notifications API. Data lives in memory
 * for the page load and follows the backend's rules: always-on messages can't be turned
 * off, tests go to the signed-in administrator's email only, wording is checked for
 * unknown fields and length, and a message sent again arrives a few seconds later.
 * `pushAvailable: false` behaves like an API without push keys (the warning shows).
 */
const LATENCY_MS = 350;
const SETTLE_MS = 4000;
const MASKED_EMAIL = 'd••••@studipod.com';
const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;
const STRAY_BRACE = /[{}]/;

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

/** Like the backend: whole numbers in range, and each second reminder after its first. */
function checkSetupRule(rule: SetupRule): SetupRule {
  for (const [field, range] of Object.entries(SETUP_RANGES)) {
    const value = rule[field as keyof typeof SETUP_RANGES];
    if (!Number.isInteger(value) || value < range.min || value > range.max) {
      fail(400, CODES.validation, 'Some settings are missing or invalid.', {
        field: `settings.${field}`,
      });
    }
  }
  const [orderField] = Object.keys(setupProblems(rule));
  if (orderField) {
    fail(400, CODES.reminderOrder, 'The second reminder must come after the first one.', {
      field: orderField,
    });
  }
  return rule;
}

function requireReason(reason: string | undefined): string {
  const text = (reason ?? '').trim();
  if (text.length < NOTIFICATION_LIMITS.reasonMin || text.length > NOTIFICATION_LIMITS.reason) {
    throw new ApiError({
      status: 400,
      code: CODES.validation,
      message: 'Check the reason and try again.',
      requestId: 'mock_req',
      fieldErrors: [{ field: 'reason', issue: text ? 'length' : 'required' }],
    });
  }
  return text;
}

function matches(term: string, ...values: string[]): boolean {
  const query = term.trim().toLowerCase();
  if (!query) return true;
  return values.some((value) => value.toLowerCase().includes(query));
}

const pageOf = <T>(items: T[], page: number, pageSize: number) => ({
  items: items.slice((page - 1) * pageSize, page * pageSize),
  page,
  pageSize,
  total: items.length,
});

type Wording = { title: string; body: string };
type ChannelState = {
  isEnabled: boolean;
  updatedAt: string | null;
  updatedBy: AdminRef | null;
  wording?: Wording;
};

const stateKey = (channel: Channel, key: string) => `${channel}:${key}`;

function channelsOf(entry: CatalogueEntry): Channel[] {
  const channels: Channel[] = [];
  if (entry.emailKey) channels.push('email');
  if (entry.push) channels.push('push');
  if (entry.inApp) channels.push('inApp');
  return channels;
}

type Row = { channel: Channel; key: string; entry: CatalogueEntry | null; name: string };

/** Every message per channel, in catalogue order; account emails close the email list. */
function allRows(): Row[] {
  const rows: Row[] = [];
  for (const entry of CATALOGUE) {
    for (const channel of channelsOf(entry)) {
      const key = channel === 'email' ? (entry.emailKey ?? entry.key) : entry.key;
      rows.push({ channel, key, entry, name: entry.name });
    }
  }
  for (const email of ALWAYS_ON_EMAILS) {
    rows.push({ channel: 'email', key: email.key, entry: null, name: email.name });
  }
  return rows;
}

export function createMockNotificationApi({
  latencyMs = LATENCY_MS,
  pushAvailable = true,
} = {}): NotificationApi {
  const now = Date.now();
  const states = new Map<string, ChannelState>();
  const deliveries = seedDeliveries(now);
  const rules: {
    session: SessionRule;
    inactivity: InactivityRule;
    setup: SetupRule;
    digests: DigestsRule;
  } = {
    setup: { ...SETUP_RULE_DEFAULTS },
    digests: { ...DIGESTS_RULE_DEFAULTS },
    session: {
      firstBefore: '24h',
      secondBefore: '1h',
      roomOpen: true,
      missedSession: true,
      ignoreQuietHours: true,
      rateSession: true,
    },
    inactivity: { comeBack: false, comeBackAfterDays: 14, examDays: false },
  };
  const ruleChanges = {
    session: { updatedAt: new Date(now - 53 * DAY_MS).toISOString(), updatedBy: KEMI },
    inactivity: { updatedAt: null as string | null, updatedBy: null as AdminRef | null },
    setup: { updatedAt: null as string | null, updatedBy: null as AdminRef | null },
    digests: { updatedAt: null as string | null, updatedBy: null as AdminRef | null },
  };
  // A few messages were changed earlier.
  states.set(stateKey('email', 'candidate.session-booked'), {
    isEnabled: true,
    updatedAt: new Date(now - 40 * DAY_MS).toISOString(),
    updatedBy: KEMI,
  });
  states.set(stateKey('push', 'session.reminder'), {
    isEnabled: true,
    updatedAt: new Date(now - 53 * DAY_MS).toISOString(),
    updatedBy: ME,
  });

  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));

  const stateOf = (channel: Channel, key: string, entry: CatalogueEntry | null): ChannelState =>
    states.get(stateKey(channel, key)) ?? {
      isEnabled: !entry?.isOffByDefault,
      updatedAt: null,
      updatedBy: null,
    };

  const findRow = (channel: Channel, key: string): Row => {
    const row = allRows().find((item) => item.channel === channel && item.key === key);
    if (!row) fail(404, 'NOT_FOUND', 'We couldn’t find this message.');
    return row;
  };

  const toRow = (row: Row): TemplateRow => {
    const state = stateOf(row.channel, row.key, row.entry);
    const fallback = ALWAYS_ON_EMAILS.find((email) => email.key === row.key);
    return {
      key: row.key,
      channel: row.channel,
      name: row.name,
      sentWhen: row.entry?.sentWhen ?? fallback?.sentWhen ?? '',
      group: row.entry?.group ?? 'account',
      sentLast7Days: state.isEnabled ? sampleSentCount(row.key, row.channel) : 0,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
      isEnabled: state.isEnabled,
      isAlwaysOn: row.entry ? row.entry.isAlwaysOn : true,
    };
  };

  const toDetail = (channel: EditableChannel, key: string): TemplateDetail => {
    const row = findRow(channel, key);
    const entry = row.entry;
    const defaults = entry?.[channel];
    if (!entry || !defaults) fail(404, 'NOT_FOUND', 'We couldn’t find this message.');
    const state = stateOf(channel, key, entry);
    const wording = state.wording ?? defaults;
    const summary = toRow(row);
    return {
      key,
      channel,
      name: summary.name,
      sentWhen: summary.sentWhen,
      group: summary.group,
      title: wording.title,
      body: wording.body,
      fields: fieldsOf(entry.fields),
      limits: {
        title: NOTIFICATION_LIMITS.title[channel],
        body: NOTIFICATION_LIMITS.body[channel],
      },
      isEnabled: summary.isEnabled,
      isAlwaysOn: summary.isAlwaysOn,
      sentLast7Days: summary.sentLast7Days,
      updatedAt: summary.updatedAt,
      updatedBy: summary.updatedBy,
    };
  };

  const checkWording = (field: 'title' | 'body', text: string, allowed: string[], max: number) => {
    if (!text.trim()) {
      throw new ApiError({
        status: 400,
        code: CODES.validation,
        message: 'Check the wording and try again.',
        requestId: 'mock_req',
        fieldErrors: [{ field, issue: 'required' }],
      });
    }
    const unknown = [...text.matchAll(PLACEHOLDER)].find(
      (match) => !allowed.includes(match[1] ?? ''),
    );
    if (unknown || STRAY_BRACE.test(text.replace(PLACEHOLDER, ''))) {
      fail(400, CODES.unknownField, 'This message doesn’t have that field.', {
        field,
        name: unknown?.[1] ?? null,
      });
    }
    if (text.length > max) {
      fail(400, CODES.tooLong, 'The text is too long.', { field, max });
    }
  };

  const deliveryRow = (item: MockDelivery): DeliveryRow => {
    if (item.status === 'sending' && item.settlesAt && Date.now() >= item.settlesAt) {
      item.status = 'delivered';
      item.reason = null;
      item.canSendAgain = false;
    }
    const person = personOf(item.person);
    return {
      id: item.id,
      shortId: `msg_${item.id.replace(/-/g, '').slice(-6)}`,
      key: item.key,
      name: item.name,
      channel: item.channel,
      user: {
        id: person.id,
        shortId: person.shortId,
        name: person.fullName,
        photoUrl: null,
      },
      status: item.status,
      reason: item.reason,
      attempts: item.attempts,
      lastTriedAt: item.lastTriedAt ? new Date(item.lastTriedAt).toISOString() : null,
      createdAt: new Date(item.createdAt).toISOString(),
      ref: item.ref,
      canSendAgain: item.canSendAgain,
    };
  };

  const findDelivery = (id: string): MockDelivery => {
    const item = deliveries.find((delivery) => delivery.id === id);
    if (!item) fail(404, 'NOT_FOUND', 'We couldn’t find this message.');
    return item;
  };

  const rulesView = (): ReminderRules => ({
    session: { ...rules.session, ...ruleChanges.session },
    inactivity: { ...rules.inactivity, ...ruleChanges.inactivity },
    setup: { ...rules.setup, ...ruleChanges.setup },
    digests: { ...rules.digests, ...ruleChanges.digests },
    billing: {
      isLive: false,
      monthlyBefore: '3d',
      yearlyBefore: '14d',
      trialEndsBefore: '2d',
      paymentFailed: true,
      everyRetry: false,
      minutesLow: true,
    },
  });

  return {
    ...createMockAnnouncements({ wait, pushAvailable }),

    async listTemplates({ channel, search, page }) {
      await wait();
      const items = allRows()
        .filter((row) => row.channel === channel)
        .map(toRow)
        .filter((row) => matches(search, row.name, row.sentWhen));
      return { ...pageOf(items, page, TEMPLATES_PAGE_SIZE), pushAvailable };
    },

    async getTemplate(channel, key) {
      await wait();
      return toDetail(channel, key);
    },

    async publishTemplate(channel, key, input) {
      await wait();
      const row = findRow(channel, key);
      const allowed = row.entry?.fields ? [...row.entry.fields] : [];
      requireReason(input.reason);
      checkWording('title', input.title, allowed, NOTIFICATION_LIMITS.title[channel]);
      checkWording('body', input.body, allowed, NOTIFICATION_LIMITS.body[channel]);
      const state = stateOf(channel, key, row.entry);
      states.set(stateKey(channel, key), {
        ...state,
        wording: { title: input.title.trim(), body: input.body.trim() },
        updatedAt: new Date().toISOString(),
        updatedBy: ME,
      });
      return toDetail(channel, key);
    },

    async turnOff(channel, key, reason) {
      await wait();
      const row = findRow(channel, key);
      if (toRow(row).isAlwaysOn) fail(409, CODES.alwaysOn, 'This message is always on.');
      requireReason(reason);
      states.set(stateKey(channel, key), {
        ...stateOf(channel, key, row.entry),
        isEnabled: false,
        updatedAt: new Date().toISOString(),
        updatedBy: ME,
      });
    },

    async turnOn(channel, key) {
      await wait();
      const row = findRow(channel, key);
      states.set(stateKey(channel, key), {
        ...stateOf(channel, key, row.entry),
        isEnabled: true,
        updatedAt: new Date().toISOString(),
        updatedBy: ME,
      });
    },

    async sendTest(channel, key) {
      await wait();
      findRow(channel, key);
      if (channel !== 'email') {
        fail(409, CODES.testEmailOnly, 'Tests can only be sent by email for now.');
      }
      return { sentTo: MASKED_EMAIL };
    },

    async listDeliveries({ status, channel, search, page }) {
      await wait();
      const rows = deliveries.map(deliveryRow);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const isToday = (row: DeliveryRow) => Date.parse(row.createdAt) >= startOfToday.getTime();
      const items = rows
        .filter((row) => status === 'all' || row.status === 'failed')
        .filter((row) => channel === 'all' || row.channel === channel)
        .filter((row) => matches(search, row.name, row.shortId, row.user.name, row.user.shortId))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return {
        ...pageOf(items, page, DELIVERIES_PAGE_SIZE),
        counts: {
          today: rows.filter(isToday).length,
          failedToday: rows.filter((row) => isToday(row) && row.status === 'failed').length,
        },
      };
    },

    async getDelivery(id): Promise<DeliveryDetail> {
      await wait();
      const item = findDelivery(id);
      return { ...deliveryRow(item), why: item.why };
    },

    async sendAgain(id) {
      await wait();
      const item = findDelivery(id);
      if (!item.canSendAgain) {
        fail(409, CODES.notResendable, 'This message can’t be sent again.');
      }
      if (item.failsAgain) {
        item.failsAgain = false;
        item.attempts += 1;
        item.lastTriedAt = Date.now();
        fail(502, 'SERVER_ERROR', 'The email service didn’t answer.');
      }
      item.status = 'sending';
      item.attempts += 1;
      item.lastTriedAt = Date.now();
      item.settlesAt = Date.now() + SETTLE_MS;
      return deliveryRow(item);
    },

    async getReminderRules() {
      await wait();
      return rulesView();
    },

    async saveReminderRule(key, settings, reason) {
      await wait();
      if (key === 'session') {
        requireReason(reason);
        const session = settings as SessionRule;
        if (reminderOrderProblem(session)) {
          fail(400, CODES.reminderOrder, 'The second reminder must come after the first.');
        }
        rules.session = { ...session };
      } else if (key === 'setup') {
        rules.setup = checkSetupRule({ ...rules.setup, ...(settings as SetupRule) });
      } else if (key === 'digests') {
        rules.digests = { ...rules.digests, ...(settings as DigestsRule) };
      } else {
        rules.inactivity = { ...(settings as InactivityRule) };
      }
      ruleChanges[key] = { updatedAt: new Date().toISOString(), updatedBy: ME };
      return rulesView();
    },
  };
}
