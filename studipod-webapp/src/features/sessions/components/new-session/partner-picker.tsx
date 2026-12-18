'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { Avatar } from '@/features/app-shell/components/avatar';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { hasPerson, PEOPLE, personOf, type Person } from '../../lib/sample-sessions';
import { useSessionsStore } from '../../lib/sessions-store';

type PartnerPickerProps = {
  labelId: string;
  value: readonly string[];
  onChange: (ids: readonly string[]) => void;
  /** The most people you can invite: the session's limit, less you. */
  max: number;
  error?: string;
};

function matches(person: Person, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  return (
    !needle ||
    person.name.toLocaleLowerCase().includes(needle) ||
    person.city.toLocaleLowerCase().includes(needle)
  );
}

/**
 * "Who are you inviting?": chosen partners as chips (avatar, full name, ×) followed by a
 * search box ("Add another partner…") that lists the rest. Arrow keys move through the
 * list, Enter adds, Backspace in an empty box removes the last chip. Once the session is
 * full the search box goes and a note says so; remove someone to add another.
 */
export function PartnerPicker({ labelId, value, onChange, max, error }: PartnerPickerProps) {
  const t = useTranslations('Sessions.newSession.who');
  const ids = useId();
  const listId = `${ids}-list`;
  const messageId = `${ids}-message`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  // Your connected partners from the API; the sample offers everyone it knows.
  const partners = useSessionsStore((state) => state.partners);
  const people = partners ? partners.filter(hasPerson).map(personOf) : Object.values(PEOPLE);
  const options = people.filter((person) => !value.includes(person.id) && matches(person, query));
  const active = Math.min(activeIndex, Math.max(0, options.length - 1));
  const isFull = value.length >= max;
  const showList = !isFull && isOpen && (options.length > 0 || query.trim().length > 0);

  const add = (person: Person) => {
    if (isFull) return;
    onChange([...value, person.id]);
    setQuery('');
    setActiveIndex(0);
    focusWithoutKeyboard(inputRef.current);
  };

  const remove = (id: string) => {
    onChange(value.filter((entry) => entry !== id));
    // When the box was hidden because the session was full, it comes back after render.
    requestAnimationFrame(() => focusWithoutKeyboard(inputRef.current));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex(Math.min(options.length - 1, active + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(Math.max(0, active - 1));
    } else if (event.key === 'Enter') {
      // Never let Enter submit the step while choosing.
      event.preventDefault();
      const option = options[active];
      if (showList && option) add(option);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
    } else if (event.key === 'Backspace' && !query && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <div
          onClick={() => inputRef.current?.focus()}
          className={cn(
            'flex min-h-12 w-full flex-wrap items-center gap-2 rounded-md border bg-surface px-2 py-1.5 transition-[border-color,box-shadow] duration-150 ease-out',
            error
              ? 'border-danger focus-within:shadow-focus-danger'
              : 'border-line-strong focus-within:border-focus focus-within:shadow-focus',
          )}
        >
          {value.filter(hasPerson).map((id) => {
            const person = personOf(id);
            return (
              <span
                key={id}
                className="flex max-w-full animate-pop items-center gap-2 rounded-full bg-brand-soft py-1 pr-1 pl-1"
              >
                <Avatar
                  initials={person.initials}
                  tone={person.tone}
                  photoUrl={person.photoUrl}
                  size={28}
                />
                <span className="truncate text-body-md font-medium text-fg">{person.name}</span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    remove(id);
                  }}
                  aria-label={t('remove', { name: person.name })}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-icon-strong transition-colors duration-150 hover:bg-surface focus-visible:shadow-focus focus-visible:outline-none max-md:size-9"
                >
                  <ShellIcon name="x" size={14} />
                </button>
              </span>
            );
          })}
          {isFull ? null : (
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-labelledby={labelId}
              aria-expanded={showList}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={
                showList && options[active] ? `${listId}-${active}` : undefined
              }
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? messageId : undefined}
              autoComplete="off"
              spellCheck={false}
              value={query}
              placeholder={value.length > 0 ? t('placeholderMore') : t('placeholder')}
              onFocus={() => setIsOpen(true)}
              onBlur={() => setIsOpen(false)}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
                setIsOpen(true);
              }}
              onKeyDown={onKeyDown}
              className="h-9 min-w-[150px] flex-1 bg-transparent px-2 text-body-md text-fg outline-none placeholder:text-fg-tertiary"
            />
          )}
        </div>

        {showList ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={t('options')}
            className="absolute inset-x-0 top-[calc(100%+6px)] z-30 flex max-h-[320px] origin-top animate-pop flex-col gap-1 overflow-y-auto rounded-lg border border-line bg-surface p-2 shadow-elevation-lg [animation-duration:150ms]"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2 text-body-sm text-fg-secondary">
                {t('noResults', { query: query.trim() })}
              </li>
            ) : null}
            {options.map((person, index) => (
              <li
                key={person.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // Keep focus in the box so the list doesn't close before the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={() => setActiveIndex(index)}
                onClick={() => add(person)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 transition-colors duration-100 ease-out',
                  index === active && 'bg-subtle',
                )}
              >
                <Avatar
                  initials={person.initials}
                  tone={person.tone}
                  photoUrl={person.photoUrl}
                  size={32}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-md font-medium text-fg">{person.name}</span>
                  <span className="truncate text-caption text-fg-tertiary">
                    {person.profession} · {person.city}
                  </span>
                </span>
                {person.isConnected ? null : (
                  <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-caption text-fg-secondary">
                    {t('notConnected')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? (
        <FieldMessage id={messageId}>{error}</FieldMessage>
      ) : value.length > 0 ? (
        <p aria-live="polite" className="text-body-sm text-fg-secondary">
          {isFull
            ? t('full', { max: max + 1 })
            : t('count', { count: value.length + 1, max: max + 1 })}
        </p>
      ) : null}
    </div>
  );
}
