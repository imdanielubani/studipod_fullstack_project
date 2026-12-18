'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { notify } from '@/components/ui/toast';
import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import type { Partner } from '@/features/matching/api';
import { usePartnersList } from '@/features/matching/hooks/use-partners';
import { partnerPresence } from '@/features/matching/lib/partner-presence';
import { presenceText, type PresenceWords } from '@/lib/presence/presence-status';
import { useMinuteNow, usePresenceWords } from '@/lib/presence/use-presence';
import { cn } from '@/lib/utilities/cn';

import { useLiveMessages } from '../hooks/use-live-messages';
import {
  memberCountOf,
  PARTNER_IDS,
  personOf,
  presenceOf,
  presenceTextOf,
  type Conversation,
  type PresenceState,
} from '../lib/sample-messages';
import { PresenceAvatar } from './presence-avatar';
import { OVERLINE } from './thread-items';

type NewMessageDialogProps = {
  open: boolean;
  conversations: readonly Conversation[];
  /**
   * With the API: everyone you can message (your conversations, newest connections first)
   * and every partner you haven't written to yet, whose conversation starts on Start.
   */
  isLive?: boolean;
  onCancel: () => void;
  onStart: (conversationId: string) => void;
  onClosed?: () => void;
};

type Option = {
  /** Unique in the list: the conversation, or the partner without one yet. */
  key: string;
  conversationId: string | null;
  personId: string | null;
  label: string;
  detail: string;
  initials: string;
  tone: AvatarTone;
  /** The partner's profile photo; null for groups and people without one. */
  photoUrl: string | null;
  isNewPartner: boolean;
  /** Their online dot, when both of you share it. */
  presence: PresenceState;
  /** "Online", "Last seen 12 min ago" or "Offline"; null when not shared (or a group). */
  status: string | null;
};

/**
 * New message (design "new message (popup)", 480px): search, then partners (the newest
 * connection first, marked New partner) and groups the candidate belongs to. Choosing one
 * and Start conversation opens it. Centred on every screen.
 */
export function NewMessageDialog({
  open,
  conversations,
  isLive = false,
  onCancel,
  onStart,
  onClosed,
}: NewMessageDialogProps) {
  const titleId = useId();
  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onCancel}
      onClosed={onClosed}
      className="md:max-h-[calc(100dvh-48px)] md:w-[480px]"
      contentClassName="max-h-[calc(100dvh-48px)]"
    >
      {open ? (
        <NewMessageForm
          titleId={titleId}
          conversations={conversations}
          isLive={isLive}
          onCancel={onCancel}
          onStart={onStart}
        />
      ) : null}
    </Dialog>
  );
}

type FormProps = Omit<NewMessageDialogProps, 'open' | 'onClosed'> & { titleId: string };

/** Live partners: new connections first, then the most recent conversations. */
function livePartnerIds(conversations: readonly Conversation[]): string[] {
  return [...conversations]
    .filter((entry) => entry.personId && !entry.isBlocked && !entry.cantMessage)
    .sort((a, b) => Number(b.isNewPartner) - Number(a.isNewPartner) || b.updatedAt - a.updatedAt)
    .flatMap((entry) => (entry.personId ? [entry.personId] : []));
}

/**
 * Partners with no conversation yet (or none in the list), the newest connections first,
 * with their status as My partners shows it (nothing when either of you hides it).
 */
function partnersWithoutConversation(
  partners: readonly Partner[],
  conversations: readonly Conversation[],
  words: PresenceWords,
  now: number,
): Option[] {
  const known = new Set(conversations.flatMap((entry) => (entry.personId ? [entry.personId] : [])));
  return [...partners]
    .filter((partner) => !known.has(partner.id))
    .sort((a, b) => b.since.localeCompare(a.since))
    .map((partner) => ({
      key: `partner:${partner.id}`,
      conversationId: null,
      personId: partner.id,
      label: partner.name,
      detail: [partner.profession, partner.city].filter(Boolean).join(' · '),
      initials: partner.initials,
      tone: 'blue',
      photoUrl: partner.photoUrl,
      isNewPartner: false,
      ...partnerStatus(partner, words, now),
    }));
}

function partnerStatus(partner: Partner, words: PresenceWords, now: number) {
  const status = partnerPresence(partner);
  return { presence: status?.state ?? null, status: presenceText(status, words, now) };
}

function NewMessageForm({ titleId, conversations, isLive, onCancel, onStart }: FormProps) {
  const t = useTranslations('Messages.newMessageDialog');
  const tm = useTranslations('Messages');
  const searchId = useId();
  const errorId = useId();
  const live = useLiveMessages();
  const partnersList = usePartnersList();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const presenceWords = usePresenceWords();
  const now = useMinuteNow();

  const partnerIds = isLive ? livePartnerIds(conversations) : PARTNER_IDS;
  // Each person's first open conversation, found once rather than once a partner.
  const conversationOf = new Map<string, Conversation>();
  for (const entry of conversations) {
    if (entry.personId && !entry.isBlocked && !conversationOf.has(entry.personId)) {
      conversationOf.set(entry.personId, entry);
    }
  }
  const withConversation: Option[] = partnerIds.flatMap((personId) => {
    const conversation = conversationOf.get(personId);
    if (!conversation) return [];
    const person = personOf(personId);
    return [
      {
        key: conversation.id,
        conversationId: conversation.id,
        personId,
        label: person.name,
        detail: [person.profession, person.city].filter(Boolean).join(' · '),
        initials: person.initials,
        tone: person.tone,
        photoUrl: person.photoUrl ?? null,
        isNewPartner: conversation.isNewPartner,
        presence: presenceOf(conversation),
        status: presenceTextOf(conversation, presenceWords, now),
      },
    ];
  });
  const partners: Option[] =
    isLive && partnersList.data
      ? [
          ...withConversation,
          ...partnersWithoutConversation(partnersList.data, conversations, presenceWords, now),
        ]
      : withConversation;
  const groups: Option[] = conversations.flatMap((conversation) =>
    conversation.group
      ? [
          {
            key: conversation.id,
            conversationId: conversation.id,
            personId: null,
            label: conversation.group.name,
            detail: t('members', { count: memberCountOf(conversation.group) }),
            initials: conversation.group.initials,
            tone: conversation.group.tone,
            photoUrl: null,
            isNewPartner: false,
            presence: null,
            status: null,
          },
        ]
      : [],
  );
  const needle = query.trim().toLocaleLowerCase();
  const matches = (option: Option) => option.label.toLocaleLowerCase().includes(needle);
  const shownPartners = partners.filter(matches);
  const shownGroups = groups.filter(matches);
  const hasResults = shownPartners.length + shownGroups.length > 0;

  const options = [...partners, ...groups];

  /** Opens the conversation, starting it first for a partner you haven't written to. */
  const startWith = async (key: string) => {
    const option = options.find((entry) => entry.key === key);
    if (!option || isStarting) return;
    if (option.conversationId) {
      onStart(option.conversationId);
      return;
    }
    if (!option.personId) return;
    setIsStarting(true);
    try {
      onStart(await live.start(option.personId));
    } catch {
      setIsStarting(false);
      notify.error({
        id: 'new-message-start',
        title: tm('toasts.startFailedTitle'),
        description: tm('toasts.startFailedBody'),
        dismissLabel: tm('toastDismiss'),
      });
    }
  };

  const renderOption = (option: Option) => {
    const isSelected = selected === option.key;
    return (
      <li key={option.key}>
        <button
          type="button"
          role="radio"
          aria-checked={isSelected}
          onClick={() => {
            setSelected(option.key);
            setHasError(false);
          }}
          onDoubleClick={() => void startWith(option.key)}
          className={cn(
            'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left',
            'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
            isSelected ? 'bg-brand-soft' : 'hover:bg-subtle',
          )}
        >
          <PresenceAvatar
            initials={option.initials}
            tone={option.tone}
            photoUrl={option.photoUrl}
            size={36}
            presence={option.presence}
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-2">
              <span className="truncate text-body-md font-medium text-fg">{option.label}</span>
              {option.isNewPartner ? (
                <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-info-fg">
                  {t('newPartner')}
                </span>
              ) : null}
            </span>
            <span className="truncate text-body-sm text-fg-tertiary">
              {[option.status, option.detail, option.isNewPartner ? t('connectedToday') : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          {isSelected ? (
            <ShellIcon name="check" size={18} className="shrink-0 animate-pop text-icon-brand" />
          ) : null}
        </button>
      </li>
    );
  };

  return (
    <form
      noValidate
      className="flex min-h-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!selected) {
          setHasError(true);
          return;
        }
        void startWith(selected);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label={tm('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
        >
          <Image
            src="/icons/onboarding/x-20-tertiary.svg"
            alt=""
            width={20}
            height={20}
            unoptimized
          />
        </button>
      </div>

      <label htmlFor={searchId} className="sr-only">
        {t('search')}
      </label>
      <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-subtle px-3 transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-focus focus-within:shadow-focus">
        <ShellIcon name="search" size={16} className="shrink-0 text-fg-tertiary" />
        <input
          id={searchId}
          type="search"
          value={query}
          data-autofocus
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search')}
          className="h-full min-w-0 flex-1 bg-transparent text-body-sm text-fg outline-none placeholder:text-fg-tertiary"
        />
      </div>

      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-describedby={hasError ? errorId : undefined}
        className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1 md:max-h-[min(420px,calc(100dvh-320px))]"
      >
        {shownPartners.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h3 className={cn(OVERLINE, 'px-3 text-fg-tertiary')}>{t('partners')}</h3>
            <ul className="flex enter-stagger flex-col">{shownPartners.map(renderOption)}</ul>
          </section>
        ) : null}
        {shownGroups.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h3 className={cn(OVERLINE, 'px-3 text-fg-tertiary')}>{t('groups')}</h3>
            <ul className="flex flex-col">{shownGroups.map(renderOption)}</ul>
          </section>
        ) : null}
        {hasResults ? null : (
          <p role="status" className="px-3 py-6 text-center text-body-sm text-fg-secondary">
            {t('noResults', { query: query.trim() })}
          </p>
        )}
      </div>
      {hasError ? <FieldMessage id={errorId}>{t('chooseFirst')}</FieldMessage> : null}
      <p className="text-caption text-fg-tertiary">{t('note')}</p>

      <DialogActions>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onCancel}
          className="max-md:h-12"
        >
          {tm('cancel')}
        </Button>
        <Button
          type="submit"
          size="md"
          disabled={isStarting}
          aria-busy={isStarting}
          className="max-md:h-12"
        >
          {t('start')}
        </Button>
      </DialogActions>
    </form>
  );
}
