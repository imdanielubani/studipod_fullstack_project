'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import type { Partner } from '@/features/matching/api';
import { Pill } from '@/features/matching/components/partner-bits';
import { usePartnersList } from '@/features/matching/hooks/use-partners';
import { toneFor } from '@/features/sessions/lib/session-mapper';
import { cn } from '@/lib/utilities/cn';

import { GROUP_RULES, type GroupDetail, type InviteResult, type InviteSkipReason } from '../api';
import { useInvitePartners } from '../hooks/use-groups';
import { useGroupToasts } from './group-bits';

type InviteDialogProps = { group: GroupDetail | null; onClose: () => void };

/** Spots left: members plus waiting invitations count toward the limit. */
export function spotsLeftOf(group: GroupDetail): number {
  return Math.max(0, group.memberLimit - group.memberCount - group.pendingInvitations.length);
}

/**
 * Invite partners (owner and moderators): the candidate's partners with a tick each, up to 20
 * at a time and no more than the spots left. People already in the group or invited are shown
 * but can't be chosen. Anyone the API skips is named with the reason.
 */
export function InviteDialog({ group, onClose }: InviteDialogProps) {
  const titleId = useId();
  const [shown, setShown] = useState(group);
  if (group && group !== shown) setShown(group);
  return (
    <Dialog
      open={group !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[520px] md:overflow-y-auto"
    >
      {shown ? (
        <InviteForm key={shown.id} group={shown} titleId={titleId} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function InviteForm({
  group,
  titleId,
  onClose,
}: {
  group: GroupDetail;
  titleId: string;
  onClose: () => void;
}) {
  const t = useTranslations('Groups.invite');
  const toasts = useGroupToasts();
  const searchId = useId();
  const errorId = useId();
  const partners = usePartnersList();
  const invite = useInvitePartners(group.id);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [error, setError] = useState<'chooseFirst' | null>(null);

  const memberIds = new Set(group.members.map((member) => member.id));
  const invitedIds = new Set(group.pendingInvitations.map((entry) => entry.invitee.id));
  const max = Math.min(GROUP_RULES.maxInvitesPerRequest, spotsLeftOf(group));
  const needle = query.trim().toLocaleLowerCase();
  const list = (partners.data ?? []).filter(
    (partner) => !needle || partner.name.toLocaleLowerCase().includes(needle),
  );
  const nameOf = (id: string) => partners.data?.find((partner) => partner.id === id)?.name ?? '';

  const toggle = (id: string) => {
    setError(null);
    setChosen((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : current.length >= max
          ? current
          : [...current, id],
    );
  };

  const reportSkipped = (result: InviteResult) => {
    if (result.skipped.length === 0) return;
    const byReason = new Map<InviteSkipReason, string[]>();
    for (const entry of result.skipped) {
      byReason.set(entry.reason, [...(byReason.get(entry.reason) ?? []), nameOf(entry.userId)]);
    }
    notify.warning({
      id: 'groups-invite-skipped',
      title: t('skippedTitle'),
      description: [...byReason]
        .map(([reason, names]) =>
          t('skippedBody', {
            names: names.filter(Boolean).join(', '),
            reason: t(`skippedReasons.${reason}`),
          }),
        )
        .join(' '),
      dismissLabel: t('cancel'),
    });
  };

  const send = () => {
    if (chosen.length === 0) {
      setError('chooseFirst');
      return;
    }
    invite.mutate(chosen, {
      onSuccess: (result) => {
        if (result.invited.length > 0) {
          toasts.success(
            'invited',
            t('sentTitle', { count: result.invited.length }),
            t('sentBody', { count: result.invited.length }),
          );
        }
        reportSkipped(result);
        onClose();
      },
      onError: (failure) => toasts.failed('invited', failure),
    });
  };

  const renderPartner = (partner: Partner) => {
    const status = memberIds.has(partner.id)
      ? t('alreadyMember')
      : invitedIds.has(partner.id)
        ? t('alreadyInvited')
        : null;
    const isChosen = chosen.includes(partner.id);
    const isDisabled = status !== null || (!isChosen && chosen.length >= max);
    return (
      <li key={partner.id}>
        <label
          className={cn(
            'flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-[background-color] duration-150 ease-out',
            'has-focus-visible:shadow-focus',
            isChosen ? 'bg-brand-soft' : 'hover:bg-subtle',
            isDisabled && 'cursor-not-allowed opacity-60 hover:bg-transparent',
          )}
        >
          <input
            type="checkbox"
            checked={isChosen || status !== null}
            disabled={isDisabled}
            onChange={() => toggle(partner.id)}
            className="size-[18px] shrink-0 cursor-pointer accent-action-primary disabled:cursor-not-allowed"
          />
          <Avatar
            initials={partner.initials}
            tone={toneFor(partner.id)}
            photoUrl={partner.photoUrl}
            size={36}
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body-md font-medium text-fg">{partner.name}</span>
            <span className="truncate text-caption text-fg-tertiary">
              {[partner.examName, partner.city].filter(Boolean).join(' · ')}
            </span>
          </span>
          {status ? <Pill tone="neutral">{status}</Pill> : null}
        </label>
      </li>
    );
  };

  const body = (() => {
    if (partners.isError) {
      return (
        <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-body-md text-fg-secondary">{t('loadFailed')}</p>
          <Button variant="secondary" size="md" onClick={() => void partners.refetch()}>
            <ShellIcon name="refresh" size={16} />
            {t('retry')}
          </Button>
        </div>
      );
    }
    if (!partners.data) {
      return (
        <ul aria-hidden className="flex flex-col gap-2">
          {[0, 1, 2].map((index) => (
            <li
              key={index}
              className="h-14 animate-pulse rounded-lg bg-subtle motion-reduce:animate-none"
            />
          ))}
        </ul>
      );
    }
    if (partners.data.length === 0) {
      return (
        <div className="flex animate-fade-in flex-col items-center gap-3 py-6 text-center">
          <p className="text-body-md font-medium text-fg">{t('noPartnersTitle')}</p>
          <p className="text-body-sm text-fg-secondary">{t('noPartnersBody')}</p>
          <Link href={SHELL_ROUTES.partners} className={buttonVariants({ size: 'md' })}>
            {t('noPartnersAction')}
          </Link>
        </div>
      );
    }
    return list.length === 0 ? (
      <p role="status" className="py-6 text-center text-body-sm text-fg-secondary">
        {t('noResults', { query: query.trim() })}
      </p>
    ) : (
      <ul className="-mx-3 flex max-h-[min(360px,50dvh)] enter-stagger flex-col overflow-y-auto">
        {list.map(renderPartner)}
      </ul>
    );
  })();

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-body-sm text-fg-secondary">
          {t('intro', { max: GROUP_RULES.maxInvitesPerRequest, name: group.name })}
        </p>
      </div>

      {partners.data && partners.data.length > 0 ? (
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            {t('search')}
          </label>
          <ShellIcon
            name="search"
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-icon"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            maxLength={80}
            autoComplete="off"
            placeholder={t('search')}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 w-full rounded-[10px] border border-line bg-surface pr-3 pl-10 text-body-md text-fg transition-[border-color,box-shadow] duration-150 ease-out outline-none placeholder:text-fg-tertiary focus:border-focus focus:shadow-focus"
          />
        </div>
      ) : null}

      {body}

      <div className="flex items-center justify-between gap-3 text-caption text-fg-tertiary">
        <span aria-live="polite">{t('selected', { count: chosen.length })}</span>
        <span>{t('spots', { count: spotsLeftOf(group) })}</span>
      </div>
      {chosen.length >= max && max > 0 ? (
        <FieldMessage tone="neutral">{t('maxReached', { max })}</FieldMessage>
      ) : null}
      {error ? <FieldMessage id={errorId}>{t(error)}</FieldMessage> : null}

      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onClose}
          disabled={invite.isPending}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          size="md"
          onClick={send}
          isLoading={invite.isPending}
          loadingLabel={t('sending')}
          aria-describedby={error ? errorId : undefined}
          className="max-md:h-12"
        >
          {t('send', { count: chosen.length })}
        </Button>
      </DialogActions>
    </div>
  );
}
