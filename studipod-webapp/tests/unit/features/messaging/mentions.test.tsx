import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MOCK_ME_ID, resetMockGroupsState } from '../../../support/mocks/groups/mock-groups-state';
import type { MessageMention } from '@/features/messaging/api';
import { createMockMessagesApi } from '../../../support/mocks/messaging/mock-messages-api';
import { Composer } from '@/features/messaging/components/composer';
import { TextBubble } from '@/features/messaging/components/thread-items';
import { mapMessages } from '@/features/messaging/lib/message-mapper';
import {
  filterCandidates,
  insertMention,
  mentionIdsFor,
  mentionParts,
  mentionQueryAt,
  mentionsName,
  type MentionCandidate,
} from '@/features/messaging/lib/mentions';
import { messages } from '@/i18n/messages';

import { messageView } from './message-fixtures';

const SARAH: MentionCandidate = { id: 'sarah', name: 'Sarah Kelly' };
const SAM: MentionCandidate = { id: 'sam', name: 'Sam Okafor' };
const CHIDI: MentionCandidate = { id: 'chidi', name: 'Chidi Okafor' };
const MEMBERS = [CHIDI, SARAH, SAM];

describe('mention helpers', () => {
  it('finds the name being typed after an @ at the caret', () => {
    expect(mentionQueryAt('Hi @sa', 6)).toEqual({ start: 3, query: 'sa' });
    expect(mentionQueryAt('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQueryAt('Hi @Sarah K', 11)).toEqual({ start: 3, query: 'Sarah K' });
  });

  it('ignores email addresses, finished words and text away from the caret', () => {
    expect(mentionQueryAt('mail sam@x.com', 14)).toBeNull();
    expect(mentionQueryAt('Hi @sa, there', 13)).toBeNull();
    expect(mentionQueryAt('Hi @sa', 2)).toBeNull();
    expect(mentionQueryAt('no at sign', 10)).toBeNull();
    expect(mentionQueryAt('Hi @a  b', 8)).toBeNull();
  });

  it('filters members by the start of their first or last name, any case', () => {
    expect(filterCandidates(MEMBERS, 'sa')).toEqual([SARAH, SAM]);
    expect(filterCandidates(MEMBERS, 'OKA')).toEqual([CHIDI, SAM]);
    expect(filterCandidates(MEMBERS, 'sarah k')).toEqual([SARAH]);
    expect(filterCandidates(MEMBERS, 'arah')).toEqual([]);
    expect(filterCandidates(MEMBERS, '')).toEqual(MEMBERS);
    expect(filterCandidates(MEMBERS, '', 2)).toEqual([CHIDI, SARAH]);
  });

  it('writes the full name in place of what was typed and puts the caret after it', () => {
    expect(insertMention('Hi @sa', { start: 3, query: 'sa' }, 6, 'Sarah Kelly')).toEqual({
      text: 'Hi @Sarah Kelly ',
      caret: 16,
    });
    expect(insertMention('@sa there', { start: 0, query: 'sa' }, 3, 'Sarah Kelly')).toEqual({
      text: '@Sarah Kelly there',
      caret: 13,
    });
  });

  it('matches "@Full Name" in any case but not as the start of a longer word', () => {
    expect(mentionsName('thanks @sarah kelly!', 'Sarah Kelly')).toBe(true);
    expect(mentionsName('@Sarah Kellyanne', 'Sarah Kelly')).toBe(false);
    expect(mentionsName('Sarah Kelly', 'Sarah Kelly')).toBe(false);
  });

  it('keeps only the ids whose name is still written, once each', () => {
    expect(mentionIdsFor('@Sarah Kelly and @Sam Okafor', [SARAH, SAM, SARAH])).toEqual([
      'sarah',
      'sam',
    ]);
    expect(mentionIdsFor('@Sarah and @Sam Okafor', [SARAH, SAM])).toEqual(['sam']);
    expect(mentionIdsFor('nobody here', [SARAH])).toEqual([]);
  });

  it('splits text into plain runs and mentions without losing a character', () => {
    const mentions: MessageMention[] = [
      { userId: 'sarah', name: 'Sarah Kelly', isMe: true },
      { userId: 'sam', name: 'Sam Okafor', isMe: false },
    ];
    const text = 'Hi @sarah kelly, ask @Sam Okafor. @Sarah Kellyanne is someone else';
    const parts = mentionParts(text, mentions);
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.filter((part) => part.kind === 'mention')).toEqual([
      { kind: 'mention', text: '@sarah kelly', isMe: true },
      { kind: 'mention', text: '@Sam Okafor', isMe: false },
    ]);
    expect(mentionParts('plain', [])).toEqual([{ kind: 'text', text: 'plain' }]);
  });

  it('prefers the longest name when one name starts another', () => {
    const parts = mentionParts('@Ben Taylor Smith', [
      { userId: 'a', name: 'Ben Taylor', isMe: false },
      { userId: 'b', name: 'Ben Taylor Smith', isMe: true },
    ]);
    expect(parts).toEqual([{ kind: 'mention', text: '@Ben Taylor Smith', isMe: true }]);
  });
});

function ComposerHarness({ onSend }: { onSend: (text: string, ids: string[]) => void }) {
  const [value, setValue] = useState('');
  const inputRef = createRef<HTMLTextAreaElement>();
  return (
    <NextIntlClientProvider locale="en-GB" messages={messages}>
      <Composer
        recipient="Final FRCA, Sep 2027"
        value={value}
        onChange={setValue}
        onSend={(text, mentions) => {
          setValue('');
          onSend(
            text,
            mentions.map((mention) => mention.userId),
          );
        }}
        inviteHref={null}
        inputRef={inputRef}
        mentionCandidates={MEMBERS}
      />
    </NextIntlClientProvider>
  );
}

/** Types into the box with the caret at the end, as a person would. */
function type(box: HTMLTextAreaElement, text: string) {
  fireEvent.change(box, {
    target: { value: text, selectionStart: text.length, selectionEnd: text.length },
  });
}

describe('the composer in a group chat', () => {
  it('suggests members after "@", filters them and picks one with the keyboard', () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    const box = screen.getByRole('combobox', { name: 'Message to Final FRCA, Sep 2027' });
    expect(box.getAttribute('aria-expanded')).toBe('false');
    act(() => box.focus());

    type(box as HTMLTextAreaElement, 'Thanks @');
    const list = screen.getByRole('listbox', { name: 'People in this group' });
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    expect(box.getAttribute('aria-expanded')).toBe('true');
    expect(box.getAttribute('aria-controls')).toBe(list.id);

    type(box as HTMLTextAreaElement, 'Thanks @sa');
    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['SKSarah Kelly', 'SOSam Okafor']);
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    expect(box.getAttribute('aria-activedescendant')).toBe(options[0]?.id);

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(within(list).getAllByRole('option')[1]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(box, { key: 'Enter' });

    expect((box as HTMLTextAreaElement).value).toBe('Thanks @Sam Okafor ');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Thanks @Sam Okafor', ['sam']);
  });

  it('picks with a click, and sends only the people still named', () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    const box = screen.getByRole('combobox') as HTMLTextAreaElement;
    act(() => box.focus());

    type(box, '@chi');
    fireEvent.click(screen.getByRole('option', { name: 'Chidi Okafor' }));
    expect(box.value).toBe('@Chidi Okafor ');

    type(box, '@Chidi Okafor and @sar');
    fireEvent.click(screen.getByRole('option', { name: 'Sarah Kelly' }));
    expect(box.value).toBe('@Chidi Okafor and @Sarah Kelly ');

    // Sarah's name is cut short again: only Chidi is still named.
    type(box, '@Chidi Okafor and @Sarah, see you');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('@Chidi Okafor and @Sarah, see you', ['chidi']);
  });

  it('closes on Escape without sending, and sends nobody when none was picked', () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    const box = screen.getByRole('combobox') as HTMLTextAreaElement;
    act(() => box.focus());

    type(box, 'Hi @sa');
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Hi @sa', []);
  });

  it('stays a plain message box without members to mention', () => {
    render(
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        <Composer
          recipient="Sarah Kelly"
          value="@sa"
          onChange={vi.fn()}
          onSend={vi.fn()}
          inviteHref={null}
          inputRef={createRef()}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole('textbox', { name: 'Message to Sarah Kelly' })).toBeTruthy();
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('mentions in a message', () => {
  it('highlights the names it mentions, yours most, and reads as plain text', () => {
    const mentions: MessageMention[] = [
      { userId: 'me', name: 'Daniel Ubani', isMe: true },
      { userId: 'sam', name: 'Sam Okafor', isMe: false },
    ];
    const { container } = render(
      <TextBubble
        text="@Daniel Ubani and @Sam Okafor, notes at www.example.com"
        isMine={false}
        isFailed={false}
        mentions={mentions}
      />,
    );
    const marked = [...container.querySelectorAll('[data-mention]')];
    expect(marked.map((node) => [node.textContent, node.getAttribute('data-mention')])).toEqual([
      ['@Daniel Ubani', 'me'],
      ['@Sam Okafor', 'other'],
    ]);
    expect(container.querySelector('p')?.textContent).toBe(
      '@Daniel Ubani and @Sam Okafor, notes at www.example.com',
    );
    expect(screen.getByRole('link', { name: 'www.example.com' })).toBeTruthy();
  });

  it('carries the API’s mentions into the thread', () => {
    const view = messageView({
      id: 'gm-9',
      fromMe: false,
      text: '@Daniel Ubani over to you',
      mentions: [{ userId: 'me', name: 'Daniel Ubani', isMe: true }],
    });
    const [item] = mapMessages([view], [], 'partner');
    expect(item?.kind === 'text' ? item.mentions : null).toEqual([
      { userId: 'me', name: 'Daniel Ubani', isMe: true },
    ]);
  });
});

describe('the mock Messages API', () => {
  beforeEach(() => resetMockGroupsState());

  it('keeps mentions of members whose full name is written, never the sender', async () => {
    const api = createMockMessagesApi();
    const sent = await api.send('c-group-final-frca', '@sarah kelly and @Mei, also @Tunde Bakare', {
      mentions: ['sarah', 'mei', 'tunde', MOCK_ME_ID],
    });
    expect(sent.mentions).toEqual([{ userId: 'sarah', name: 'Sarah Kelly', isMe: false }]);
  });

  it('seeds a group message that mentions you and one that mentions someone else', async () => {
    const api = createMockMessagesApi();
    const page = await api.messages('c-group-final-frca');
    const named = page.items.flatMap((item) => item.mentions ?? []);
    expect(named).toEqual([
      { userId: MOCK_ME_ID, name: 'Daniel Ubani', isMe: true },
      { userId: 'james', name: 'James Mitchell', isMe: false },
    ]);
  });
});
